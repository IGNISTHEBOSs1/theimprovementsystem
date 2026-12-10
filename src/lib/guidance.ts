import { type Quest, getQuestRole } from "@/types/quest";
import {
  deriveTrajectory,
  deriveTrajectoryTolerance,
  deriveResolvedAt,
  deriveGoalPace,
} from "@/lib/trajectory";
import { toServerLocalDate } from "@/lib/serverTime";

export interface GuidanceMessage {
  id: string;
  text: string;
  nextStep?: string;
  strength: number;
}

export interface GuidanceContextOptions {
  primaryGoal?: string | null;
  startDate?: string | null;
  targetDate?: string | null;
  timeWindow?: string | null;
  horizonDays?: number;
  timezone?: string;
  nowMs?: number;
}

const MIN_REPEAT_COUNT = 3;
const MIN_FAILURES_FOR_WEEKDAY_RULE = 3;
const WEEKDAY_CONCENTRATION_THRESHOLD = 0.5;
const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const MIN_TRAJECTORY_EVIDENCE = 4;
const MIN_RESOLVED_PER_PRIORITY = 3;
const MIN_COMPLETION_RATE_GAP = 0.35;
const MIN_RESOLVED_PER_SERIES = 3;
const MIN_SERIES_RELIABILITY_GAP = 0.35;
const MIN_RESOLVED_PER_GOAL_GROUP = 3;
const MIN_GOAL_LINKAGE_GAP = 0.35;
const MIN_MISSES_WITH_FOLLOWUP_FOR_RECOVERY_RULE = 2;
const RECOVERY_REPEAT_FAILURE_THRESHOLD = 0.6;

/**
 * Day 1-3 Cold Start / Early Baseline:
 * Clear signal + single concrete first step.
 */
function earlyBaselineGuidance(
  quests: Quest[],
  _options?: GuidanceContextOptions
): GuidanceMessage | null {
  const resolved = quests.filter((q) => q.completed || q.failed);
  const active = quests.filter((q) => !q.completed && !q.failed);

  if (resolved.length >= 4) return null;
  if (quests.length === 0) return null;

  const focusCount = active.filter((q) => getQuestRole(q) === "focus").length;
  const routineCount = active.filter((q) => getQuestRole(q) === "routine").length;

  if (resolved.length === 0 && active.length > 0) {
    const setupDesc =
      focusCount > 0 && routineCount > 0
        ? `Your main focus and ${routineCount} daily ${routineCount === 1 ? "routine are" : "routines are"} ready.`
        : focusCount > 0
          ? "Your main focus is set for today."
          : `${routineCount} ${routineCount === 1 ? "routine is" : "routines are"} queued for today.`;

    return {
      id: "early-baseline",
      text: setupDesc,
      nextStep: "Finish your main focus task first today to start your 90-day record.",
      strength: 0.72,
    };
  }

  const completedCount = resolved.filter((q) => q.completed).length;
  return {
    id: "early-baseline",
    text: `You've finished ${completedCount} of your first ${resolved.length} tasks.`,
    nextStep: "Complete today's main focus task to build your steady pace.",
    strength: 0.65,
  };
}

/**
 * Same one-shot task logged 3+ times without a schedule.
 */
function repeatedCommitmentGuidance(quests: Quest[]): GuidanceMessage | null {
  const oneShotTitles = quests
    .filter((q) => q && !q.seriesId && q.title)
    .map((q) => (q.title || "").trim().toLowerCase())
    .filter(Boolean);

  const counts = new Map<string, number>();
  for (const title of oneShotTitles) {
    counts.set(title, (counts.get(title) ?? 0) + 1);
  }

  let best: { title: string; count: number } | null = null;
  for (const [title, count] of counts) {
    if (count >= MIN_REPEAT_COUNT && (!best || count > best.count)) {
      best = { title, count };
    }
  }
  if (!best) return null;

  const original =
    quests.find((q) => (q?.title || "").trim().toLowerCase() === best!.title)?.title ??
    best.title;

  return {
    id: "repeated-commitment",
    text: `You added "${original}" ${best.count} separate times.`,
    nextStep: "Turn it into a repeating routine so it schedules itself automatically.",
    strength: Math.min(best.count / 6, 1),
  };
}

/**
 * Misses concentrated on one local weekday.
 */
function weekdayMissPatternGuidance(quests: Quest[], timezone: string): GuidanceMessage | null {
  const failed = quests.filter((q) => q.failed);
  if (failed.length < MIN_FAILURES_FOR_WEEKDAY_RULE) return null;

  const countsByWeekday = new Array(7).fill(0) as number[];
  for (const quest of failed) {
    const weekday = toServerLocalDate(new Date(deriveResolvedAt(quest)), timezone).weekday;
    countsByWeekday[weekday] += 1;
  }

  const maxCount = Math.max(...countsByWeekday);
  const weekday = countsByWeekday.indexOf(maxCount);
  if (maxCount / failed.length < WEEKDAY_CONCENTRATION_THRESHOLD) return null;

  const dayLabel = WEEKDAY_NAMES[weekday];
  return {
    id: "weekday-miss-pattern",
    text: `${maxCount} of your last ${failed.length} misses happened on ${dayLabel}.`,
    nextStep: `Keep ${dayLabel} lighter or move harder tasks to an easier day.`,
    strength: (maxCount / failed.length) * Math.min(failed.length / 8, 1),
  };
}

/**
 * One recurring routine performing well below overall rate.
 */
function seriesReliabilityGuidance(quests: Quest[]): GuidanceMessage | null {
  const resolved = quests.filter((q) => q.completed || q.failed);
  if (resolved.length < MIN_RESOLVED_PER_SERIES) return null;
  const overallRate = resolved.filter((q) => q.completed).length / resolved.length;

  const bySeriesId = new Map<string, Quest[]>();
  for (const quest of resolved) {
    if (!quest.seriesId) continue;
    const existing = bySeriesId.get(quest.seriesId) ?? [];
    existing.push(quest);
    bySeriesId.set(quest.seriesId, existing);
  }

  let worst: { title: string; rate: number; count: number } | null = null;
  for (const occurrences of bySeriesId.values()) {
    if (occurrences.length < MIN_RESOLVED_PER_SERIES) continue;
    const rate = occurrences.filter((q) => q.completed).length / occurrences.length;
    if (overallRate - rate < MIN_SERIES_RELIABILITY_GAP) continue;
    if (!worst || rate < worst.rate) {
      const mostRecentTitle = [...occurrences].sort(
        (a, b) => deriveResolvedAt(b).localeCompare(deriveResolvedAt(a))
      )[0].title;
      worst = { title: mostRecentTitle, rate, count: occurrences.length };
    }
  }
  if (!worst) return null;

  return {
    id: "series-reliability",
    text: `"${worst.title}" finishes ${Math.round(worst.rate * 100)}% of the time, below your ${Math.round(overallRate * 100)}% average.`,
    nextStep: "Drop a tough weekday or pause this routine to ease pressure.",
    strength: (overallRate - worst.rate) * Math.min(worst.count / 8, 1),
  };
}

/**
 * Primary Focus vs Supporting Routines imbalance.
 */
function focusRoutineGapGuidance(quests: Quest[]): GuidanceMessage | null {
  const resolved = quests.filter((q) => q.completed || q.failed);
  const focusItems = resolved.filter((q) => getQuestRole(q) === "focus");
  const routineItems = resolved.filter((q) => getQuestRole(q) === "routine");

  if (focusItems.length < 2 || routineItems.length < 3) return null;

  const focusRate = focusItems.filter((q) => q.completed).length / focusItems.length;
  const routineRate = routineItems.filter((q) => q.completed).length / routineItems.length;

  if (routineRate - focusRate < 0.25) return null;

  return {
    id: "focus-routine-gap",
    text: `You finish ${Math.round(routineRate * 100)}% of routines, but only ${Math.round(focusRate * 100)}% of your Primary Focus tasks.`,
    nextStep: "Do your single Primary Focus task first before checking off smaller routines.",
    strength: (routineRate - focusRate) * Math.min(focusItems.length / 5, 1) + 0.08,
  };
}

/**
 * Flex buffer status & pace check.
 */
function bufferMarginGuidance(
  quests: Quest[],
  options?: GuidanceContextOptions
): GuidanceMessage | null {
  const resolved = quests.filter((q) => q.completed || q.failed);
  if (resolved.length < MIN_TRAJECTORY_EVIDENCE) return null;

  const pace = deriveGoalPace(
    quests,
    options?.targetDate ?? null,
    options?.nowMs,
    options?.primaryGoal,
    {
      horizonDays: options?.horizonDays,
      timezone: options?.timezone,
      startDate: options?.startDate,
    }
  );
  if (!pace) return null;

  if (pace.bufferDaysRemaining <= 0) {
    return {
      id: "buffer-margin",
      text: `All ${pace.bufferDaysTotal} flex days are used; your target shifted +${pace.horizonExtensionDays} days.`,
      nextStep: "Pick one small goal task today to hold your finish date steady.",
      strength: 0.92,
    };
  }

  if (pace.paceRatio >= 0.9) {
    return {
      id: "buffer-margin",
      text: `You're right on pace with ${pace.bufferDaysRemaining} of ${pace.bufferDaysTotal} flex days still available.`,
      nextStep: "Keep finishing one goal task per day in your focus window.",
      strength: 0.58,
    };
  }

  if (pace.bufferDaysRemaining <= Math.max(1, Math.floor(pace.bufferDaysTotal / 2))) {
    return {
      id: "buffer-margin",
      text: `Only ${pace.bufferDaysRemaining} of ${pace.bufferDaysTotal} flex days remain in your ${pace.targetCycleQuests}-day cushion.`,
      nextStep: "Pause optional routines this week and focus strictly on your main goal task.",
      strength: 0.78,
    };
  }

  return {
    id: "buffer-margin",
    text: `You're inside your safety margin with ${pace.bufferDaysRemaining} of ${pace.bufferDaysTotal} flex days left.`,
    nextStep: "Stay steady with one goal task today so you don't spend extra flex days.",
    strength: 0.56,
  };
}

/**
 * Strongest weekday for consistent operators.
 */
function peakExecutionDayGuidance(quests: Quest[], timezone: string): GuidanceMessage | null {
  const resolved = quests.filter((q) => q.completed || q.failed);
  if (resolved.length < 6) return null;

  const byDay = new Map<number, { completed: number; total: number }>();
  for (const q of resolved) {
    const day = toServerLocalDate(new Date(deriveResolvedAt(q)), timezone).weekday;
    const stat = byDay.get(day) ?? { completed: 0, total: 0 };
    stat.total += 1;
    if (q.completed) stat.completed += 1;
    byDay.set(day, stat);
  }

  let bestDay: { day: number; rate: number; total: number } | null = null;
  let qualifyingDays = 0;
  for (const [day, stat] of byDay.entries()) {
    if (stat.total < 2) continue;
    qualifyingDays += 1;
    const rate = stat.completed / stat.total;
    if (!bestDay || rate > bestDay.rate || (rate === bestDay.rate && stat.total > bestDay.total)) {
      bestDay = { day, rate, total: stat.total };
    }
  }

  if (!bestDay || qualifyingDays < 2 || bestDay.rate < 0.75) return null;

  const dayLabel = WEEKDAY_NAMES[bestDay.day];
  return {
    id: "peak-execution-day",
    text: `${dayLabel} is your strongest day (${Math.round(bestDay.rate * 100)}% completed).`,
    nextStep: `Schedule your hardest weekly milestone on ${dayLabel}.`,
    strength: bestDay.rate * Math.min(bestDay.total / 5, 0.85) * 0.65,
  };
}

/**
 * Routine overload check.
 */
function routineLoadBalanceGuidance(quests: Quest[]): GuidanceMessage | null {
  const activeRoutines = quests.filter(
    (q) => !q.completed && !q.failed && getQuestRole(q) === "routine"
  );
  const resolvedRoutines = quests.filter(
    (q) => (q.completed || q.failed) && getQuestRole(q) === "routine"
  );

  if (activeRoutines.length < 4 || resolvedRoutines.length < 6) return null;

  const rate =
    resolvedRoutines.filter((q) => q.completed).length / resolvedRoutines.length;
  if (rate >= 0.55) return null;

  return {
    id: "routine-load-balance",
    text: `${activeRoutines.length} daily routines are active, with ${Math.round(rate * 100)}% getting done.`,
    nextStep: "Pause 1 or 2 extra routines until your core habits reach 75%+.",
    strength: (0.75 - rate) * Math.min(resolvedRoutines.length / 10, 1) + 0.12,
  };
}

/**
 * Return after 3+ inactive days.
 */
function reentryCadenceGuidance(
  quests: Quest[],
  options?: GuidanceContextOptions
): GuidanceMessage | null {
  const resolved = quests
    .filter((q) => q.completed || q.failed)
    .sort((a, b) => deriveResolvedAt(b).localeCompare(deriveResolvedAt(a)));
  if (resolved.length === 0) return null;

  const lastMs = new Date(deriveResolvedAt(resolved[0])).getTime();
  const nowMs = options?.nowMs ?? Date.now();
  if (!Number.isFinite(lastMs)) return null;

  const daysGap = Math.floor((nowMs - lastMs) / (1000 * 60 * 60 * 24));
  if (daysGap < 3) return null;

  return {
    id: "reentry-cadence",
    text: `It has been ${daysGap} days since your last logged task.`,
    nextStep: "Do one easy 15-minute task today to get moving again—nothing was reset.",
    strength: Math.min(0.6 + (daysGap - 3) * 0.05, 0.9),
  };
}

/**
 * Goal-linked vs unlinked divergence.
 */
function goalLinkageGapGuidance(quests: Quest[]): GuidanceMessage | null {
  const resolved = quests.filter((q) => q.completed || q.failed);
  const linked = resolved.filter((q) => q.linkedToGoal);
  const unlinked = resolved.filter((q) => !q.linkedToGoal);
  if (
    linked.length < MIN_RESOLVED_PER_GOAL_GROUP ||
    unlinked.length < MIN_RESOLVED_PER_GOAL_GROUP
  ) {
    return null;
  }

  const linkedRate = linked.filter((q) => q.completed).length / linked.length;
  const unlinkedRate = unlinked.filter((q) => q.completed).length / unlinked.length;
  const gap = linkedRate - unlinkedRate;
  if (Math.abs(gap) < MIN_GOAL_LINKAGE_GAP) return null;

  return gap < 0
    ? {
        id: "goal-linkage-gap",
        text: `Goal tasks finish ${Math.round(linkedRate * 100)}% vs ${Math.round(unlinkedRate * 100)}% for everyday tasks.`,
        nextStep: "Make each goal step smaller (around 30–45 minutes) so it is easier to start.",
        strength: Math.abs(gap) * Math.min(Math.min(linked.length, unlinked.length) / 8, 1),
      }
    : {
        id: "goal-linkage-gap",
        text: `Goal tasks finish ${Math.round(linkedRate * 100)}% vs ${Math.round(unlinkedRate * 100)}% for unlinked tasks.`,
        nextStep: "Keep tying your daily work directly to your 90-day focus.",
        strength: Math.abs(gap) * Math.min(Math.min(linked.length, unlinked.length) / 8, 1),
      };
}

/**
 * Recovery after a miss.
 */
function recoveryAfterMissGuidance(quests: Quest[]): GuidanceMessage | null {
  const resolved = [...quests.filter((q) => q.completed || q.failed)].sort(
    (a, b) => deriveResolvedAt(a).localeCompare(deriveResolvedAt(b))
  );

  let followedByAnotherMiss = 0;
  let missesWithFollowup = 0;
  for (let i = 0; i < resolved.length - 1; i++) {
    if (!resolved[i].failed) continue;
    missesWithFollowup += 1;
    if (resolved[i + 1].failed) followedByAnotherMiss += 1;
  }
  if (missesWithFollowup < MIN_MISSES_WITH_FOLLOWUP_FOR_RECOVERY_RULE) return null;

  const repeatRate = followedByAnotherMiss / missesWithFollowup;
  if (repeatRate < RECOVERY_REPEAT_FAILURE_THRESHOLD) return null;

  return {
    id: "recovery-after-miss",
    text: `After a missed day, the next task is also missed ${Math.round(repeatRate * 100)}% of the time.`,
    nextStep: "Cut tomorrow's goal in half right after any miss so restarting feels easy.",
    strength: repeatRate * Math.min(missesWithFollowup / 8, 1),
  };
}

/**
 * Trajectory lagging behind ±10% tolerance cone.
 */
function trajectoryPositionGuidance(quests: Quest[]): GuidanceMessage | null {
  const trajectory = deriveTrajectory(quests);
  if (trajectory.actual.length < MIN_TRAJECTORY_EVIDENCE) return null;

  const intendedEnd =
    trajectory.intended.length > 0
      ? trajectory.intended[trajectory.intended.length - 1].position
      : 0;
  const deficit = intendedEnd - trajectory.currentPosition;
  const tolerance = deriveTrajectoryTolerance(trajectory);
  if (deficit <= tolerance) return null;

  return {
    id: "trajectory-position",
    text: `You have ${deficit} catch-up steps remaining on your goal plan.`,
    nextStep: "Finish one goal-linked focus block each day this week to close the gap.",
    strength: Math.min((deficit - tolerance) / 10, 1),
  };
}

/**
 * Priority completion gap.
 */
function priorityCompletionGuidance(quests: Quest[]): GuidanceMessage | null {
  const resolved = quests.filter((q) => q.completed || q.failed);
  const priorities: Quest["priority"][] = ["Essential", "Important", "Optional"];

  const rates = priorities
    .map((priority) => {
      const inTier = resolved.filter((q) => q.priority === priority);
      if (inTier.length < MIN_RESOLVED_PER_PRIORITY) return null;
      return {
        priority,
        rate: inTier.filter((q) => q.completed).length / inTier.length,
        count: inTier.length,
      };
    })
    .filter(
      (r): r is { priority: Quest["priority"]; rate: number; count: number } => r !== null
    );

  if (rates.length < 2) return null;

  const best = rates.reduce((a, b) => (b.rate > a.rate ? b : a));
  const worst = rates.reduce((a, b) => (b.rate < a.rate ? b : a));
  if (best.priority === worst.priority || best.rate - worst.rate < MIN_COMPLETION_RATE_GAP) {
    return null;
  }

  return {
    id: "priority-completion-pattern",
    text: `${worst.priority} tasks finish ${Math.round(worst.rate * 100)}% vs ${Math.round(best.rate * 100)}% for ${best.priority}.`,
    nextStep: `Drop optional ${worst.priority.toLowerCase()} tasks on busy days to protect your energy.`,
    strength:
      (best.rate - worst.rate) * Math.min(Math.min(best.count, worst.count) / 8, 1),
  };
}

export function deriveGuidance(
  quests: Quest[],
  timezone: string,
  options?: GuidanceContextOptions
): GuidanceMessage[] {
  const safeQuests = Array.isArray(quests) ? quests.filter(Boolean) : [];
  const safeTz = timezone || "UTC";
  const messages: GuidanceMessage[] = [];

  const rules: Array<() => GuidanceMessage | null> = [
    () => earlyBaselineGuidance(safeQuests, options),
    () => reentryCadenceGuidance(safeQuests, options),
    () => focusRoutineGapGuidance(safeQuests),
    () => routineLoadBalanceGuidance(safeQuests),
    () => repeatedCommitmentGuidance(safeQuests),
    () => weekdayMissPatternGuidance(safeQuests, safeTz),
    () => seriesReliabilityGuidance(safeQuests),
    () => recoveryAfterMissGuidance(safeQuests),
    () => trajectoryPositionGuidance(safeQuests),
    () => bufferMarginGuidance(safeQuests, options),
    () => peakExecutionDayGuidance(safeQuests, safeTz),
    () => goalLinkageGapGuidance(safeQuests),
    () => priorityCompletionGuidance(safeQuests),
  ];

  for (const runRule of rules) {
    try {
      const msg = runRule();
      if (msg) messages.push(msg);
    } catch {
      /* ignore */
    }
  }

  return messages;
}

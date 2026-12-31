import type { Quest } from "@/types/quest";
import type { GoalDomain } from "@/lib/goalDomain";
import {
  deriveTrajectory,
  deriveTrajectoryTolerance,
} from "@/lib/trajectory";
import { addDaysToDateKey, diffCalendarDays } from "@/lib/paceEngine";
import {
  confidenceFromCount,
  evidenceTierFromConfidence,
  getMultiDayBlackoutDays,
  isDismissedItem,
  reconstructGuideEvidence,
  summarizeGuideBundle,
  type ConfidenceTier,
  type DateRange,
  type EvidenceTier,
  type GuideContextOptions,
  type GuideEvidenceBundle,
  type GuideSummary,
  type InsightActionKind,
} from "@/lib/guideEvidence";
import { deriveDedupedInsightsFromBundle, type Insight } from "@/lib/insights";

export interface GuidanceMessage {
  id: string;
  text: string;
  nextStep?: string;
  caveat: string;
  experiment?: string;
  confidence?: ConfidenceTier;
  evidenceTier?: EvidenceTier;
  sampleSize?: number;
  fingerprint?: string;
  targetSeriesId?: string;
  stretchRange?: DateRange;
  dedupeGroup?: string;
  actionKind?: InsightActionKind;
  strength: number;
}

export type GuidanceContextOptions = GuideContextOptions;

export interface GuideFeedItem {
  key: string;
  source: "insight" | "guidance";
  id: string;
  categoryLabel: string;
  observation: string;
  evidence?: string;
  adjustment: string;
  caveat: string;
  experiment?: string;
  confidence: ConfidenceTier;
  evidenceTier: EvidenceTier;
  sampleSize?: number;
  fingerprint?: string;
  targetSeriesId?: string;
  stretchRange?: DateRange;
  actionKind?: InsightActionKind;
  ratio?: { value: number; total: number };
  comparison?: Insight["comparison"];
  strength: number;
}

export interface GuideFeedResult {
  summary: GuideSummary;
  hero: GuideFeedItem | null;
  secondary: GuideFeedItem[];
  all: GuideFeedItem[];
  guidance: GuidanceMessage[];
  insights: Insight[];
}

const MIN_REPEAT_COUNT = 3;
const MIN_FAILURES_FOR_WEEKDAY_RULE = 4;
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
const MIN_RESOLVED_PER_SERIES = 4;
const MIN_SERIES_RELIABILITY_GAP = 0.35;
const MIN_MISSES_WITH_FOLLOWUP_FOR_RECOVERY_RULE = 3;
const RECOVERY_REPEAT_FAILURE_THRESHOLD = 0.6;

function withTier(confidence: ConfidenceTier): {
  confidence: ConfidenceTier;
  evidenceTier: EvidenceTier;
} {
  return {
    confidence,
    evidenceTier: evidenceTierFromConfidence(confidence),
  };
}

function domainStarterTip(domain: GoalDomain): string {
  switch (domain) {
    case "academics":
      return "Open your notes for 15 quiet minutes on one topic—starting small beats waiting to feel ready.";
    case "athletics":
      return "Start with an easy session you know you can finish—showing up smoothly beats going too hard early.";
    case "engineering":
      return "Pick one small piece you can finish today—steady daily steps add up faster than big sprints.";
    case "intellectual":
      return "Read or practice for 15 quiet minutes today—keep the start easy so it sticks.";
    case "financial":
      return "Take one small money step today—simple daily tracking beats complex plans.";
    case "career":
      return "Finish one clear step on your main work today so your week starts with momentum.";
    case "health":
      return "Start with one simple health step you can repeat even on a busy day.";
    case "general":
    default:
      return "Start with one clear, doable step on your main focus today.";
  }
}

/**
 * Day 1-3 Cold Start / Early Orientation:
 * Only counts tasks actually due today (never stale expired tasks from earlier days),
 * avoids domain jargon and rigid "always do focus first" commands, and keeps Days 1-3 light.
 */
function earlyBaselineGuidance(bundle: GuideEvidenceBundle): GuidanceMessage | null {
  if (bundle.resolvedOccurrences.length >= 4) return null;
  if (bundle.occurrences.length === 0) return null;

  const activeToday = bundle.activeTodayOccurrences;
  const focusCount = activeToday.filter((o) => o.role === "focus").length;
  const routineCount = activeToday.filter((o) => o.role === "routine").length;

  const completedCount = bundle.resolvedOccurrences.filter(
    (o) => o.outcome === "completed",
  ).length;

  if (completedCount === 0 && activeToday.length > 0) {
    const setupDesc =
      focusCount > 0 && routineCount > 0
        ? `Your main focus and ${routineCount} daily ${routineCount === 1 ? "routine are" : "routines are"} ready for today.`
        : focusCount > 0
          ? "Your main focus is set for today."
          : `${routineCount} ${routineCount === 1 ? "routine is" : "routines are"} queued for today.`;

    return {
      id: "early-baseline",
      text: setupDesc,
      nextStep: domainStarterTip(bundle.goalDomain),
      caveat: "Early check—real patterns need about 4–7 logged days before they become clear.",
      ...withTier("early"),
      sampleSize: activeToday.length,
      fingerprint: "early-baseline:day1",
      actionKind: "open-tasks",
      strength: 0.72,
    };
  }

  if (bundle.resolvedOccurrences.length === 0) return null;

  return {
    id: "early-baseline",
    text: `You've finished ${completedCount} of your first ${bundle.resolvedOccurrences.length} tasks.`,
    nextStep: "Keep logging normally for a few days so your real patterns can show up.",
    caveat: "Too early for deeper patterns yet—give it a few more days of normal use.",
    ...withTier("early"),
    sampleSize: bundle.resolvedOccurrences.length,
    fingerprint: `early-baseline:${completedCount}-${bundle.resolvedOccurrences.length}`,
    actionKind: "open-tasks",
    strength: 0.65,
  };
}

function isPausedDate(dayKey: string, pauses: GuideEvidenceBundle["allPauses"]): boolean {
  for (const p of pauses) {
    if (p?.startDate && p?.endDate && dayKey >= p.startDate && dayKey <= p.endDate) {
      return true;
    }
  }
  return false;
}

/**
 * Return after 3+ unpaused inactive days.
 */
function reentryCadenceGuidance(bundle: GuideEvidenceBundle): GuidanceMessage | null {
  if (!bundle.lastCompletionDay) return null;
  if (bundle.lastCompletionDay >= bundle.todayStr) return null;

  const span = diffCalendarDays(bundle.lastCompletionDay, bundle.todayStr);
  if (span < 3) return null;

  let unpausedClosedDays = 0;
  let firstUnpausedBlank: string | null = null;
  let lastUnpausedBlank: string | null = null;
  for (let i = 1; i < span; i++) {
    const dk = addDaysToDateKey(bundle.lastCompletionDay, i);
    if (!isPausedDate(dk, bundle.allPauses)) {
      unpausedClosedDays += 1;
      if (!firstUnpausedBlank) firstUnpausedBlank = dk;
      lastUnpausedBlank = dk;
    }
  }
  if (unpausedClosedDays < 3) return null;

  const stretchRange =
    firstUnpausedBlank && lastUnpausedBlank
      ? { startDate: firstUnpausedBlank, endDate: lastUnpausedBlank }
      : undefined;

  return {
    id: "reentry-cadence",
    text: `It has been ${unpausedClosedDays} days (outside planned breaks) since your last logged task.`,
    nextStep: "Do one easy 5-minute step today to get moving again—nothing was reset.",
    experiment: "Try today: pick a scaled-down starter version of one task to restart cleanly.",
    caveat:
      "Counts days with no check-offs outside planned breaks—ignore or mark a break if you worked offline or rested.",
    ...withTier("early"),
    sampleSize: unpausedClosedDays,
    fingerprint: `reentry-cadence:${bundle.lastCompletionDay}`,
    stretchRange,
    dedupeGroup: "gap-reentry",
    actionKind: stretchRange ? "mark-break" : "open-tasks",
    strength: Math.min(0.6 + (unpausedClosedDays - 3) * 0.05, 0.87),
  };
}

/**
 * Same one-shot task added 3+ times without a schedule.
 * Separates completed repeats (make a routine) from uncompleted repeats (rewrite or drop).
 */
function repeatedCommitmentGuidance(bundle: GuideEvidenceBundle): GuidanceMessage | null {
  const oneShots = bundle.occurrences.filter((o) => !o.seriesId && o.title.trim());
  const byTitle = new Map<
    string,
    { displayTitle: string; total: number; completed: number; uncompleted: number }
  >();

  for (const occ of oneShots) {
    const key = occ.title.trim().toLowerCase();
    const stat = byTitle.get(key) ?? {
      displayTitle: occ.title.trim(),
      total: 0,
      completed: 0,
      uncompleted: 0,
    };
    stat.total += 1;
    if (occ.outcome === "completed") stat.completed += 1;
    else if (occ.outcome === "missed") stat.uncompleted += 1;
    byTitle.set(key, stat);
  }

  let best: {
    key: string;
    displayTitle: string;
    total: number;
    completed: number;
    uncompleted: number;
  } | null = null;

  for (const [key, stat] of byTitle) {
    if (stat.total >= MIN_REPEAT_COUNT && (!best || stat.total > best.total)) {
      best = { key, ...stat };
    }
  }
  if (!best) return null;

  const conf = confidenceFromCount(best.total);
  if (best.uncompleted >= 2 && best.completed < best.uncompleted) {
    return {
      id: "repeated-commitment",
      text: `You re-added "${best.displayTitle}" ${best.total} times and skipped it ${best.uncompleted} times.`,
      nextStep:
        "Rewrite it into one specific first action—or drop it guilt-free if it doesn't really matter.",
      experiment: `Try for 7 days: replace "${best.displayTitle}" with a concrete first step that has a clear finish line.`,
      caveat:
        "Based on repeating task titles—ignore if each entry was a genuinely different sub-task.",
      ...withTier(conf),
      sampleSize: best.total,
      fingerprint: `repeated-commitment:stalled:${best.key}`,
      actionKind: "shrink-task",
      strength: Math.min(0.45 + best.uncompleted * 0.1, 0.88),
    };
  }

  return {
    id: "repeated-commitment",
    text: `You added "${best.displayTitle}" ${best.total} separate times.`,
    nextStep: "Turn it into a repeating routine so it schedules itself automatically.",
    caveat: "Ignore if this only comes up sporadically rather than on fixed days.",
    ...withTier(conf),
    sampleSize: best.total,
    fingerprint: `repeated-commitment:routine:${best.key}`,
    actionKind: "open-tasks",
    strength: Math.min(best.total / 6, 0.82),
  };
}

/**
 * Misses concentrated on one local weekday (>=4 misses required to prevent tiny-sample noise).
 */
function weekdayMissPatternGuidance(bundle: GuideEvidenceBundle): GuidanceMessage | null {
  const missed = bundle.resolvedOccurrences.filter((o) => o.outcome === "missed");
  if (missed.length < MIN_FAILURES_FOR_WEEKDAY_RULE) return null;

  const countsByWeekday = new Array(7).fill(0) as number[];
  for (const occ of missed) {
    countsByWeekday[occ.activeWeekday] += 1;
  }

  const maxCount = Math.max(...countsByWeekday);
  const weekday = countsByWeekday.indexOf(maxCount);
  if (maxCount / missed.length < WEEKDAY_CONCENTRATION_THRESHOLD) return null;

  const dayLabel = WEEKDAY_NAMES[weekday];
  const conf = confidenceFromCount(missed.length);
  return {
    id: "weekday-miss-pattern",
    text: `${maxCount} of your last ${missed.length} misses happened on ${dayLabel}.`,
    nextStep: `Keep ${dayLabel} lighter or move harder tasks to an easier day.`,
    experiment: `Try for 2 weeks: drop optional routines on ${dayLabel} so only your main focus stays.`,
    caveat: `Based on ${missed.length} unlogged tasks—if one busy ${dayLabel} event skewed this, dismiss it.`,
    ...withTier(conf),
    sampleSize: missed.length,
    fingerprint: `weekday-miss-pattern:${dayLabel}`,
    dedupeGroup: "weekly-rhythm",
    actionKind: "rebalance",
    strength: (maxCount / missed.length) * Math.min(missed.length / 8, 1),
  };
}

/**
 * One active (non-paused) recurring routine performing well below overall rate.
 */
function seriesReliabilityGuidance(bundle: GuideEvidenceBundle): GuidanceMessage | null {
  const blackoutDays = getMultiDayBlackoutDays(bundle);
  const resolved = bundle.resolvedOccurrences.filter(
    (o) => !(o.isUnspawned && blackoutDays.has(o.evidenceDay)),
  );
  if (resolved.length < MIN_RESOLVED_PER_SERIES) return null;
  const overallRate =
    resolved.filter((o) => o.outcome === "completed").length / resolved.length;

  const bySeriesId = new Map<string, typeof resolved>();
  for (const occ of resolved) {
    if (!occ.seriesId) continue;
    const info = bundle.seriesLatest.get(occ.seriesId);
    if (!info || info.isPaused) continue;
    const existing = bySeriesId.get(occ.seriesId) ?? [];
    existing.push(occ);
    bySeriesId.set(occ.seriesId, existing);
  }

  let worst: { seriesId: string; title: string; rate: number; count: number } | null = null;
  for (const [seriesId, occurrences] of bySeriesId) {
    if (occurrences.length < MIN_RESOLVED_PER_SERIES) continue;
    const r =
      occurrences.filter((o) => o.outcome === "completed").length / occurrences.length;
    if (overallRate - r < MIN_SERIES_RELIABILITY_GAP) continue;
    if (!worst || r < worst.rate) {
      const title = bundle.seriesLatest.get(seriesId)?.title ?? occurrences[0].title;
      worst = { seriesId, title, rate: r, count: occurrences.length };
    }
  }
  if (!worst) return null;

  const conf = confidenceFromCount(worst.count);
  return {
    id: "series-reliability",
    text: `"${worst.title}" finishes ${Math.round(worst.rate * 100)}% of the time, below your ${Math.round(overallRate * 100)}% average.`,
    nextStep: "Drop a tough weekday or pause this routine to ease pressure.",
    experiment: `Try for 7 days: drop 1–2 hard days from "${worst.title}" or pause it completely.`,
    caveat: `Based on ${worst.count} logged checks for "${worst.title}" (paused days excluded).`,
    ...withTier(conf),
    sampleSize: worst.count,
    fingerprint: `series-reliability:${worst.seriesId}`,
    targetSeriesId: worst.seriesId,
    dedupeGroup: `series-friction:${worst.seriesId}`,
    actionKind: "rebalance",
    strength: (overallRate - worst.rate) * Math.min(worst.count / 8, 1),
  };
}

/**
 * Primary Focus vs Supporting Routines imbalance (resolved gaps or busy-routine days without Focus).
 */
function focusRoutineGapGuidance(bundle: GuideEvidenceBundle): GuidanceMessage | null {
  const resolved = bundle.resolvedOccurrences;
  const focusItems = resolved.filter((o) => o.role === "focus");
  const routineItems = resolved.filter((o) => o.role === "routine");

  const crowdedDays = Array.from(bundle.dailyMap.values()).filter(
    (d) => !d.isPaused && d.routinesWithoutFocus,
  ).length;

  const focusRate =
    focusItems.length > 0
      ? focusItems.filter((o) => o.outcome === "completed").length / focusItems.length
      : 0;
  const routineRate =
    routineItems.length > 0
      ? routineItems.filter((o) => o.outcome === "completed").length / routineItems.length
      : 0;

  const hasRateGap =
    focusItems.length >= 2 && routineItems.length >= 3 && routineRate - focusRate >= 0.25;
  if (!hasRateGap && crowdedDays < 2) return null;

  const sample = Math.max(focusItems.length + routineItems.length, crowdedDays * 2);
  const conf = confidenceFromCount(sample);
  return {
    id: "focus-routine-gap",
    text:
      crowdedDays >= 2
        ? `On ${crowdedDays} days you finished 2+ routines while your Primary Focus stayed undone.`
        : `You finish ${Math.round(routineRate * 100)}% of routines, but only ${Math.round(focusRate * 100)}% of your Primary Focus tasks.`,
    nextStep:
      "Start a short block on your single Primary Focus before checking off smaller routines.",
    experiment:
      "Try for 5 days: open your Primary Focus before checking off any daily routine.",
    caveat: "If you worked on your main focus offline without checking it off, ignore this.",
    ...withTier(conf),
    sampleSize: sample,
    fingerprint: "focus-routine-gap",
    dedupeGroup: "focus-vs-routine",
    actionKind: "focus-first",
    strength:
      Math.max(0.25, routineRate - focusRate) *
        Math.min(Math.max(focusItems.length, crowdedDays) / 5, 1) +
      0.1,
  };
}

/**
 * Flex buffer status check — only surfaces when extra days are half used or exhausted.
 * Never echoes obvious "on pace / healthy" status already shown in the top telemetry strip,
 * and never uses banned terms "behind" or "critical" or false "add Pause in Profile" copy.
 */
function bufferMarginGuidance(bundle: GuideEvidenceBundle): GuidanceMessage | null {
  const pace = bundle.pace;
  if (!pace) return null;

  const hasRealEvidence =
    bundle.resolvedOccurrences.length >= MIN_TRAJECTORY_EVIDENCE ||
    pace.completedGoalQuests + pace.failedGoalQuests >= MIN_TRAJECTORY_EVIDENCE;
  if (!hasRealEvidence) return null;

  if (pace.bufferDaysRemaining <= 0) {
    return {
      id: "buffer-margin",
      text: `All ${pace.bufferDaysTotal} extra days are used; your finish date moved +${pace.horizonExtensionDays} days.`,
      nextStep: "Pick one small goal task today to hold your finish date steady.",
      caveat:
        "Unlogged past days count as missed—if you took planned travel or rest, mark that stretch as a break here in Guide.",
      ...withTier("solid"),
      sampleSize: pace.elapsedDays,
      fingerprint: "buffer-margin:exhausted",
      dedupeGroup: "buffer-status",
      actionKind: "view-pace",
      strength: 0.92,
    };
  }

  if (pace.bufferDaysRemaining <= Math.max(1, Math.floor(pace.bufferDaysTotal / 2))) {
    const conf = confidenceFromCount(pace.elapsedDays);
    return {
      id: "buffer-margin",
      text: `Only ${pace.bufferDaysRemaining} of ${pace.bufferDaysTotal} extra days remain in your ${pace.targetCycleQuests}-day plan.`,
      nextStep: "Pause extra routines this week and stick to your main goal task.",
      experiment: "Try for 7 days: keep only your main goal task and 1 keystone routine active.",
      caveat:
        "Includes unpaused past days with no logged goal steps—mark planned breaks if any gap was intentional.",
      ...withTier(conf),
      sampleSize: pace.elapsedDays,
      fingerprint: "buffer-margin:half-used",
      dedupeGroup: "buffer-status",
      actionKind: "view-pace",
      strength: 0.78,
    };
  }

  return null;
}

/**
 * Daily unit cap education when user repeatedly piles >= 2 goal tasks on one day while still losing extra days.
 */
function bingeCapGuidance(bundle: GuideEvidenceBundle): GuidanceMessage | null {
  const multiGoalDays = bundle.closedUnpausedDays.filter((d) => d.goalCompletions >= 2);
  if (multiGoalDays.length < 2) return null;
  if (!bundle.pace || bundle.pace.failedGoalQuests < 2) return null;

  const conf = confidenceFromCount(multiGoalDays.length + bundle.pace.failedGoalQuests);
  return {
    id: "binge-cap",
    text: `On ${multiGoalDays.length} days you logged 2+ goal tasks, yet extra days still drained on blank days.`,
    nextStep:
      "Each calendar day only counts 1 goal day toward your finish date—save extra energy for tomorrow.",
    experiment:
      "Try for 7 days: stop goal work after 1 finished step and carry momentum to the next day.",
    caveat:
      "Useful extra effort still helps your skill, it just doesn't bank ahead on the calendar.",
    ...withTier(conf),
    sampleSize: multiGoalDays.length,
    fingerprint: "binge-cap",
    dedupeGroup: "binge-cap",
    actionKind: "view-pace",
    strength: 0.74,
  };
}

/**
 * Routine overload check (active routines today vs >=8 resolved routine checks).
 */
function routineLoadBalanceGuidance(bundle: GuideEvidenceBundle): GuidanceMessage | null {
  const activeRoutines = bundle.activeTodayOccurrences.filter((o) => o.role === "routine");
  const resolvedRoutines = bundle.resolvedOccurrences.filter((o) => o.role === "routine");

  if (activeRoutines.length < 4 || resolvedRoutines.length < 8) return null;

  const r =
    resolvedRoutines.filter((o) => o.outcome === "completed").length / resolvedRoutines.length;
  if (r >= 0.55) return null;

  const conf = confidenceFromCount(resolvedRoutines.length);
  return {
    id: "routine-load-balance",
    text: `${activeRoutines.length} daily routines are active, with ${Math.round(r * 100)}% getting done.`,
    nextStep: "Pause 1 or 2 extra routines until your core habits reach 75%+.",
    experiment: "Try for 7 days: drop down to 2 routines until both feel effortless.",
    caveat: "Ignore if you added extra routines recently and haven't settled into them yet.",
    ...withTier(conf),
    sampleSize: resolvedRoutines.length,
    fingerprint: "routine-load-balance",
    actionKind: "pause-series",
    strength: (0.75 - r) * Math.min(resolvedRoutines.length / 10, 1) + 0.12,
  };
}

/**
 * Day-level "Never Miss Twice" recovery check (respects pauses, scheduled days, and >=3 follow-ups).
 */
function hasPausedDayBetween(
  olderKey: string,
  newerKey: string,
  allPauses: GuideEvidenceBundle["allPauses"],
): boolean {
  const span = diffCalendarDays(olderKey, newerKey);
  if (span <= 1) return false;
  for (let i = 1; i < span; i++) {
    if (isPausedDate(addDaysToDateKey(olderKey, i), allPauses)) {
      return true;
    }
  }
  return false;
}

/**
 * Day-level "Never Miss Twice" recovery check (counts distinct miss episodes so one multi-day
 * vacation/illness never inflates into N fake failures; respects pauses and scheduled days).
 */
function recoveryAfterMissGuidance(bundle: GuideEvidenceBundle): GuidanceMessage | null {
  const scheduledDays = bundle.closedUnpausedDays.filter((d) => d.isScheduledDay);
  let followedByAnotherMiss = 0;
  let missesWithFollowup = 0;

  const hasScheduledCalendarDays = scheduledDays.some(
    (d) => d.focusMissed > 0 || d.routineMissed > 0 || d.scheduledSeriesIds.size > 0,
  );
  if (scheduledDays.length >= 4 && hasScheduledCalendarDays) {
    let prevWasMissed = false;
    for (let i = 0; i < scheduledDays.length - 1; i++) {
      const curr = scheduledDays[i];
      const next = scheduledDays[i + 1];
      const currMissed =
        curr.totalCompletions === 0 &&
        (curr.focusMissed > 0 || curr.routineMissed > 0 || curr.scheduledSeriesIds.size > 0);
      if (!currMissed) {
        prevWasMissed = false;
        continue;
      }
      if (prevWasMissed) {
        continue;
      }
      prevWasMissed = true;
      if (hasPausedDayBetween(curr.dateStr, next.dateStr, bundle.allPauses)) continue;
      missesWithFollowup += 1;
      if (next.totalCompletions === 0) followedByAnotherMiss += 1;
    }
  }

  if (missesWithFollowup < MIN_MISSES_WITH_FOLLOWUP_FOR_RECOVERY_RULE) {
    followedByAnotherMiss = 0;
    missesWithFollowup = 0;

    const dayOutcomes = new Map<string, { completed: number; missed: number }>();
    for (const occ of bundle.resolvedOccurrences) {
      const stat = dayOutcomes.get(occ.evidenceDay) ?? { completed: 0, missed: 0 };
      if (occ.outcome === "completed") stat.completed += 1;
      else stat.missed += 1;
      dayOutcomes.set(occ.evidenceDay, stat);
    }
    const sortedDays = Array.from(dayOutcomes.entries()).sort(([a], [b]) => a.localeCompare(b));
    let prevWasMissed = false;
    for (let i = 0; i < sortedDays.length - 1; i++) {
      const [currDay, curr] = sortedDays[i];
      const [nextDay, next] = sortedDays[i + 1];
      const currMissed = curr.missed > 0 && curr.completed === 0;
      if (!currMissed) {
        prevWasMissed = false;
        continue;
      }
      if (prevWasMissed) {
        continue;
      }
      prevWasMissed = true;
      if (hasPausedDayBetween(currDay, nextDay, bundle.allPauses)) continue;
      missesWithFollowup += 1;
      if (next.missed > 0 && next.completed === 0) followedByAnotherMiss += 1;
    }
  }

  if (missesWithFollowup < MIN_MISSES_WITH_FOLLOWUP_FOR_RECOVERY_RULE) return null;

  const repeatRate = followedByAnotherMiss / missesWithFollowup;
  if (repeatRate < RECOVERY_REPEAT_FAILURE_THRESHOLD) return null;

  const conf = confidenceFromCount(missesWithFollowup * 2);
  return {
    id: "recovery-after-miss",
    text: `After a missed day, the next scheduled day also goes unlogged ${Math.round(repeatRate * 100)}% of the time.`,
    nextStep:
      "Cut tomorrow's goal step in half right after any miss so restarting feels easy.",
    experiment:
      "Try for 2 weeks: keep a lighter fallback version of your main task ready for any day after a miss.",
    caveat: "Paused days are excluded—ignore if multi-day gaps were planned travel or illness.",
    ...withTier(conf),
    sampleSize: missesWithFollowup,
    fingerprint: "recovery-after-miss",
    actionKind: "open-tasks",
    strength: Math.min(0.86, repeatRate * Math.min(missesWithFollowup / 6, 1) + 0.08),
  };
}

/**
 * Pace gap check using live paceEngine results in production (or deriveTrajectory fallback when pace is absent).
 * Never uses banned "behind" or "critical" terms.
 */
function trajectoryPositionGuidance(
  quests: Quest[],
  bundle: GuideEvidenceBundle,
  options?: GuidanceContextOptions,
): GuidanceMessage | null {
  if (bundle.pace) {
    const { failedGoalQuests, bufferDaysTotal, completedGoalQuests, elapsedDays } = bundle.pace;
    if (completedGoalQuests + failedGoalQuests < MIN_TRAJECTORY_EVIDENCE) return null;
    const deficit = failedGoalQuests;
    if (deficit <= bufferDaysTotal) return null;

    const conf = confidenceFromCount(elapsedDays);
    return {
      id: "trajectory-position",
      text: `You have ${deficit - bufferDaysTotal} catch-up days beyond your ${bufferDaysTotal} extra days.`,
      nextStep: "Finish one goal-linked task each day this week to stop further date shifts.",
      caveat:
        "Check that any daily routines serving your goal have \"Counts toward goal\" enabled.",
      ...withTier(conf),
      sampleSize: elapsedDays,
      fingerprint: `trajectory-position:${deficit - bufferDaysTotal > 5 ? "wide" : "mild"}`,
      dedupeGroup: "buffer-status",
      actionKind: "view-pace",
      strength: Math.min((deficit - bufferDaysTotal) / 10, 0.88),
    };
  }

  const trajectory = deriveTrajectory(quests, options?.primaryGoal, bundle.timezone);
  if (trajectory.actual.length < MIN_TRAJECTORY_EVIDENCE) return null;

  const intendedEnd =
    trajectory.intended.length > 0
      ? trajectory.intended[trajectory.intended.length - 1].position
      : 0;
  const deficit = intendedEnd - trajectory.currentPosition;
  const tolerance = deriveTrajectoryTolerance(trajectory);
  if (deficit <= tolerance) return null;

  const conf = confidenceFromCount(trajectory.actual.length);
  return {
    id: "trajectory-position",
    text: `You have ${deficit} catch-up steps remaining on your goal plan.`,
    nextStep: "Finish one goal-linked focus block each day this week to close the gap.",
    caveat: "Check that any daily routines serving your goal have \"Counts toward goal\" enabled.",
    ...withTier(conf),
    sampleSize: trajectory.actual.length,
    fingerprint: `trajectory-position:${deficit > 5 ? "wide" : "mild"}`,
    dedupeGroup: "buffer-status",
    actionKind: "view-pace",
    strength: Math.min((deficit - tolerance) / 10, 0.88),
  };
}

function deriveDedupedGuidanceFromBundle(
  quests: Quest[],
  bundle: GuideEvidenceBundle,
  options?: GuidanceContextOptions,
): GuidanceMessage[] {
  const messages: GuidanceMessage[] = [];

  const rules: Array<() => GuidanceMessage | null> = [
    () => earlyBaselineGuidance(bundle),
    () => reentryCadenceGuidance(bundle),
    () => bingeCapGuidance(bundle),
    () => focusRoutineGapGuidance(bundle),
    () => routineLoadBalanceGuidance(bundle),
    () => repeatedCommitmentGuidance(bundle),
    () => weekdayMissPatternGuidance(bundle),
    () => seriesReliabilityGuidance(bundle),
    () => recoveryAfterMissGuidance(bundle),
    () => trajectoryPositionGuidance(quests, bundle, options),
    () => bufferMarginGuidance(bundle),
  ];

  for (const runRule of rules) {
    try {
      const msg = runRule();
      if (msg) messages.push(msg);
    } catch {
      /* ignore individual rule error */
    }
  }

  // Deduplicate guidance rules sharing a dedupeGroup BEFORE dismissal filtering
  // so dismissing a strong message never surfaces a weaker redundant twin.
  const sorted = [...messages].sort((a, b) => b.strength - a.strength);
  const seenGroups = new Set<string>();
  const deduped: GuidanceMessage[] = [];
  for (const msg of sorted) {
    if (msg.dedupeGroup) {
      if (seenGroups.has(msg.dedupeGroup)) continue;
      seenGroups.add(msg.dedupeGroup);
    }
    deduped.push(msg);
  }
  return deduped;
}

export function deriveGuidance(
  quests: Quest[],
  timezone: string,
  options?: GuidanceContextOptions,
): GuidanceMessage[] {
  const safeQuests = Array.isArray(quests) ? quests.filter(Boolean) : [];
  const hasCompletions = Array.isArray(options?.completions) && options.completions.length > 0;
  if (safeQuests.length === 0 && !hasCompletions) return [];

  const safeTz = timezone || options?.timezone || "UTC";
  const bundle = reconstructGuideEvidence(safeQuests, safeTz, options);
  return deriveDedupedGuidanceFromBundle(safeQuests, bundle, options).filter(
    (msg) => !isDismissedItem(msg.id, msg.fingerprint, options),
  );
}

const GUIDANCE_CATEGORY_LABELS: Record<string, string> = {
  "early-baseline": "Getting Started",
  "reentry-cadence": "Quiet Stretch",
  "binge-cap": "Pacing Trap",
  "focus-routine-gap": "Focus Balance",
  "routine-load-balance": "Routine Load",
  "buffer-margin": "Extra Days",
  "repeated-commitment": "Repeating Task",
  "weekday-miss-pattern": "Day Pattern",
  "series-reliability": "List Weight",
  "recovery-after-miss": "Recovery",
  "trajectory-position": "Pace Check",
};

/**
 * Unified, zero-duplicate Guide feed combining Insights and Guidance, ranking by strength,
 * resolving semantic overlaps cleanly via `dedupeGroup` before dismissal filtering so
 * dismissing a winner never reveals its redundant twin, and prioritizing Quiet Stretch shields.
 */
export function deriveGuideFeed(
  quests: Quest[],
  timezone: string,
  options?: GuidanceContextOptions,
): GuideFeedResult {
  const safeQuests = Array.isArray(quests) ? quests.filter(Boolean) : [];
  const safeTz = timezone || options?.timezone || "UTC";
  const optsWithTz: GuidanceContextOptions = { ...options, timezone: safeTz };
  const hasCompletions = Array.isArray(options?.completions) && options.completions.length > 0;
  const bundle = reconstructGuideEvidence(safeQuests, safeTz, optsWithTz);
  const summary = summarizeGuideBundle(bundle);

  if (safeQuests.length === 0 && !hasCompletions) {
    return {
      summary,
      hero: null,
      secondary: [],
      all: [],
      guidance: [],
      insights: [],
    };
  }

  const rawGuidance = deriveDedupedGuidanceFromBundle(safeQuests, bundle, optsWithTz);
  const rawInsights = deriveDedupedInsightsFromBundle(bundle);

  const combined: Array<GuideFeedItem & { dedupeGroup?: string; sourceRank: number }> = [
    ...rawInsights.map((ins) => {
      const conf = ins.confidence ?? "early";
      return {
        key: `insight-${ins.id}`,
        source: "insight" as const,
        id: ins.id,
        categoryLabel: ins.categoryLabel,
        observation: ins.observation,
        evidence: ins.evidence,
        adjustment: ins.adjustment || "Keep moving at a comfortable daily pace.",
        caveat: ins.caveat,
        experiment: ins.experiment,
        confidence: conf,
        evidenceTier: ins.evidenceTier ?? evidenceTierFromConfidence(conf),
        sampleSize: ins.sampleSize,
        fingerprint: ins.fingerprint,
        targetSeriesId: ins.targetSeriesId,
        stretchRange: ins.stretchRange,
        actionKind: ins.actionKind,
        ratio: ins.ratio,
        comparison: ins.comparison,
        strength: ins.strength,
        dedupeGroup: ins.dedupeGroup,
        sourceRank: 2,
      };
    }),
    ...rawGuidance.map((g) => {
      const conf = g.confidence ?? "early";
      return {
        key: `guidance-${g.id}`,
        source: "guidance" as const,
        id: g.id,
        categoryLabel: GUIDANCE_CATEGORY_LABELS[g.id] ?? "Pattern",
        observation: g.text,
        adjustment: g.nextStep || "Pick one small step today.",
        caveat: g.caveat,
        experiment: g.experiment,
        confidence: conf,
        evidenceTier: g.evidenceTier ?? evidenceTierFromConfidence(conf),
        sampleSize: g.sampleSize,
        fingerprint: g.fingerprint,
        targetSeriesId: g.targetSeriesId,
        stretchRange: g.stretchRange,
        actionKind: g.actionKind,
        strength: g.strength,
        dedupeGroup: g.dedupeGroup,
        sourceRank: 1,
      };
    }),
  ];

  // Prefer higher strength, and break ties in favor of richer Insights over Guidance
  combined.sort((a, b) => {
    const diff = b.strength - a.strength;
    if (Math.abs(diff) > 0.02) return diff;
    return b.sourceRank - a.sourceRank;
  });

  // Deduplicate across Insights + Guidance BEFORE filtering dismissed items so dismissing
  // a card in a shared semantic group never pops up its redundant twin from the other module.
  const seenGroups = new Set<string>();
  const deduped: GuideFeedItem[] = [];
  for (const item of combined) {
    if (item.dedupeGroup) {
      if (seenGroups.has(item.dedupeGroup)) continue;
      seenGroups.add(item.dedupeGroup);
    }
    if (isDismissedItem(item.id, item.fingerprint, optsWithTz)) continue;
    const { dedupeGroup: _dg, sourceRank: _sr, ...clean } = item;
    deduped.push(clean);
  }

  const guidance = rawGuidance.filter((g) => !isDismissedItem(g.id, g.fingerprint, optsWithTz));
  const insights = rawInsights.filter((ins) => !isDismissedItem(ins.id, ins.fingerprint, optsWithTz));
  const hero = deduped[0] ?? null;
  const secondary = deduped.slice(1);

  return {
    summary,
    hero,
    secondary,
    all: deduped,
    guidance,
    insights,
  };
}

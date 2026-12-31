import {
  confidenceFromCount,
  evidenceTierFromConfidence,
  getMultiDayBlackoutDays,
  isDismissedItem,
  reconstructGuideEvidence,
  type ConfidenceTier,
  type DateRange,
  type EvidenceOccurrence,
  type EvidenceTier,
  type GuideContextOptions,
  type GuideEvidenceBundle,
  type InsightActionKind,
} from "@/lib/guideEvidence";
import { addDaysToDateKey, diffCalendarDays } from "@/lib/paceEngine";
import type { Quest } from "@/types/quest";

export type { InsightActionKind };

export type InsightCategory =
  | "momentum"
  | "follow-through"
  | "recurring-friction"
  | "goal-alignment"
  | "cadence-stability"
  | "focus-balance"
  | "pace-pattern"
  | "keystone-habit"
  | "energy-rhythm"
  | "schedule-drift"
  | "stretch-shield"
  | "priority-avoidance"
  | "comeback";

export type InsightContextOptions = GuideContextOptions;

export interface Insight {
  id: string;
  category: InsightCategory;
  categoryLabel: string;
  observation: string;
  evidence: string;
  interpretation?: string;
  adjustment?: string;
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
  ratio?: { value: number; total: number };
  comparison?: {
    recentRate: number;
    previousRate: number;
    recentCompleted: number;
    recentTotal: number;
    previousCompleted: number;
    previousTotal: number;
    delta: number;
  };
  strength: number;
}

const MIN_GOAL_ALIGNMENT_SAMPLE = 4;
const MIN_MOMENTUM_SWING = 0.15;

function rate(completed: number, total: number): number {
  return total > 0 ? completed / total : 0;
}

function formatShortDate(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return dt.toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  });
}

function withTier(confidence: ConfidenceTier): {
  confidence: ConfidenceTier;
  evidenceTier: EvidenceTier;
} {
  return {
    confidence,
    evidenceTier: evidenceTierFromConfidence(confidence),
  };
}

function hasPausedDayBetween(
  olderKey: string,
  newerKey: string,
  allPauses: GuideEvidenceBundle["allPauses"],
): boolean {
  const span = diffCalendarDays(olderKey, newerKey);
  if (span <= 1) return false;
  for (let i = 1; i < span; i++) {
    const dk = addDaysToDateKey(olderKey, i);
    for (const p of allPauses) {
      if (p?.startDate && p?.endDate && dk >= p.startDate && dk <= p.endDate) {
        return true;
      }
    }
  }
  return false;
}

/**
 * 0. Off-Baseline Stretch Shield:
 * Detects a >=3 day quiet stretch right after >=50% steady progress and offers
 * 1-tap planned-break marking so life interruptions never skew other patterns.
 */
function offBaselineStretchInsight(bundle: GuideEvidenceBundle): Insight | null {
  const scheduledDays = bundle.closedUnpausedDays.filter((d) => d.isScheduledDay);
  if (scheduledDays.length < 6) return null;

  const stretches: Array<{ startDate: string; endDate: string; length: number }> = [];
  let runStart: string | null = null;
  let runEnd: string | null = null;
  let runLen = 0;

  for (let i = 0; i < scheduledDays.length; i++) {
    const curr = scheduledDays[i];
    const prev = i > 0 ? scheduledDays[i - 1] : null;
    const isConsecutive =
      prev !== null &&
      diffCalendarDays(prev.dateStr, curr.dateStr) >= 1 &&
      !hasPausedDayBetween(prev.dateStr, curr.dateStr, bundle.allPauses) &&
      curr.totalCompletions === 0;

    if (curr.totalCompletions === 0) {
      if (runStart && isConsecutive) {
        runEnd = curr.dateStr;
        runLen += 1;
      } else {
        if (runStart && runEnd && runLen >= 3) {
          stretches.push({ startDate: runStart, endDate: runEnd, length: runLen });
        }
        runStart = curr.dateStr;
        runEnd = curr.dateStr;
        runLen = 1;
      }
    } else {
      if (runStart && runEnd && runLen >= 3) {
        stretches.push({ startDate: runStart, endDate: runEnd, length: runLen });
      }
      runStart = null;
      runEnd = null;
      runLen = 0;
    }
  }
  if (runStart && runEnd && runLen >= 3) {
    stretches.push({ startDate: runStart, endDate: runEnd, length: runLen });
  }

  if (stretches.length === 0) return null;

  for (let idx = stretches.length - 1; idx >= 0; idx--) {
    const stretch = stretches[idx];
    if (bundle.todayStr && diffCalendarDays(stretch.endDate, bundle.todayStr) > 14) {
      continue;
    }
    const preWindow = scheduledDays
      .filter((d) => d.dateStr < stretch.startDate)
      .slice(-7);
    if (preWindow.length < 3) continue;

    const preActive = preWindow.filter((d) => d.totalCompletions > 0).length;
    if (preActive / preWindow.length < 0.5) continue;

    const startLabel = formatShortDate(stretch.startDate);
    const endLabel = formatShortDate(stretch.endDate);
    const rangeLabel = `${startLabel}–${endLabel}`;
    const conf = confidenceFromCount(preWindow.length + stretch.length);

    return {
      id: "off-baseline-stretch",
      category: "stretch-shield",
      categoryLabel: "Quiet Stretch",
      observation: `You had a ${stretch.length}-day quiet stretch (${rangeLabel}) after showing up steadily.`,
      evidence: `Before ${startLabel}, you finished tasks on ${preActive} of ${preWindow.length} days—then ${stretch.length} days stayed empty.`,
      adjustment:
        "If that was travel, illness, or an unusually busy week, mark it as a break so those days don't skew your other patterns.",
      experiment:
        "Mark those dates as a planned break if life got busy, or pick one tiny starter step today.",
      caveat:
        "The app only sees logged check-offs, not offline work or planned rest. Marking a break keeps your other insights honest.",
      ...withTier(conf),
      sampleSize: preWindow.length + stretch.length,
      fingerprint: `off-baseline-stretch:${stretch.startDate}:${stretch.endDate}`,
      stretchRange: { startDate: stretch.startDate, endDate: stretch.endDate },
      dedupeGroup: "gap-reentry",
      actionKind: "mark-break",
      ratio: { value: preActive, total: preWindow.length },
      strength: 0.89,
    };
  }

  return null;
}

/**
 * 1. Reserve-Protection Turnaround:
 * Highlights when a user with low extra days left held their finish date steady
 * through 4+ consecutive goal-linked days.
 */
function reserveTurnaroundInsight(bundle: GuideEvidenceBundle): Insight | null {
  const pace = bundle.pace;
  if (!pace || pace.completedGoalQuests < 4) return null;

  const bufferTight =
    pace.failedGoalQuests >= 2 &&
    (pace.bufferDaysRemaining <= Math.max(2, Math.floor(pace.bufferDaysTotal * 0.5)) ||
      pace.horizonExtensionDays > 0);
  if (!bufferTight) return null;

  const closedCalendarDays = bundle.closedUnpausedDays;
  if (closedCalendarDays.length < 4) return null;

  let consecutiveGoalDays = 0;
  const todayEv = bundle.dailyMap.get(bundle.todayStr);
  if (todayEv && !todayEv.isPaused && todayEv.goalCompletions > 0) {
    consecutiveGoalDays += 1;
  }

  for (let i = closedCalendarDays.length - 1; i >= 0; i--) {
    const day = closedCalendarDays[i];
    if (day.goalCompletions > 0) {
      consecutiveGoalDays += 1;
    } else {
      break;
    }
  }

  if (consecutiveGoalDays < 4) return null;

  const conf = confidenceFromCount(pace.completedGoalQuests, bundle.elapsedDays);
  return {
    id: "reserve-turnaround",
    category: "pace-pattern",
    categoryLabel: "Holding Steady",
    observation: `Your last ${consecutiveGoalDays} goal days kept your finish date from slipping.`,
    evidence: `You've banked ${pace.completedGoalQuests} goal days total with ${pace.bufferDaysRemaining} of ${pace.bufferDaysTotal} extra days left—1 goal step per day held the line.`,
    adjustment:
      "Keep today's goal step small enough to finish easily—one goal task per day holds your date steady.",
    caveat:
      "Counts unpaused days where at least one task linked to your goal was checked off.",
    ...withTier(conf),
    sampleSize: consecutiveGoalDays,
    fingerprint: `reserve-turnaround:${consecutiveGoalDays >= 7 ? "7plus" : "4plus"}`,
    dedupeGroup: "buffer-status",
    actionKind: "view-pace",
    ratio: { value: pace.completedGoalQuests, total: pace.targetCycleQuests },
    strength: 0.94,
  };
}

/**
 * 2. Heavy-day binge hangover (uniquely Kinetic: DAILY_UNIT_CAP = 1).
 * Doing 3+ tasks in one day does not bank extra goal days and often leaves the next scheduled day blank.
 */
function bingeHangoverInsight(bundle: GuideEvidenceBundle): Insight | null {
  const days = bundle.closedUnpausedDays;
  if (days.length < 5) return null;

  let surgeTotal = 0;
  let surgeNextBlank = 0;
  let steadyTotal = 0;
  let steadyNextBlank = 0;
  let multiGoalDays = 0;

  for (let i = 0; i < days.length - 1; i++) {
    const curr = days[i];
    const next = days[i + 1];
    if (diffCalendarDays(curr.dateStr, next.dateStr) !== 1) continue;
    if (!next.isScheduledDay) continue;

    if (curr.totalCompletions >= 3) {
      surgeTotal += 1;
      if (curr.goalCompletions >= 2) multiGoalDays += 1;
      if (next.totalCompletions === 0) surgeNextBlank += 1;
    } else if (curr.totalCompletions >= 1) {
      steadyTotal += 1;
      if (next.totalCompletions === 0) steadyNextBlank += 1;
    }
  }

  const enoughSurge =
    surgeTotal >= 3 || (surgeTotal === 2 && surgeNextBlank === 2 && steadyTotal >= 3);
  if (!enoughSurge || steadyTotal < 2) return null;

  const surgeBlankRate = rate(surgeNextBlank, surgeTotal);
  const steadyBlankRate = rate(steadyNextBlank, steadyTotal);
  const gap = surgeBlankRate - steadyBlankRate;
  if (surgeBlankRate < 0.5 || gap < 0.25) return null;

  const capNote =
    multiGoalDays >= 2
      ? " Doing extra goal tasks in one day still counts as 1 goal day."
      : "";
  const conf = confidenceFromCount(surgeTotal + steadyTotal, days.length);

  return {
    id: "binge-hangover",
    category: "pace-pattern",
    categoryLabel: "Pacing Trap",
    observation: "Heavy 3+ task days often leave tomorrow blank.",
    evidence: `After ${surgeTotal} heavy days, the next scheduled day stayed empty ${Math.round(surgeBlankRate * 100)}% of the time—vs ${Math.round(steadyBlankRate * 100)}% after 1–2 task days.${capNote}`,
    adjustment:
      "Stop at 1 main focus + 1 routine on high-energy days and save the rest for tomorrow.",
    experiment:
      "Try for 7 days: leave extra tasks for tomorrow once you finish 1 main focus + 1 routine.",
    caveat:
      "Logs only see checked tasks—ignore this if you planned the day after a big push as rest.",
    ...withTier(conf),
    sampleSize: surgeTotal + steadyTotal,
    fingerprint: `binge-hangover:${multiGoalDays >= 2 ? "cap" : "burst"}`,
    dedupeGroup: "binge-cap",
    actionKind: "view-pace",
    ratio: { value: surgeNextBlank, total: surgeTotal },
    strength: 0.78 + Math.min(gap * 0.25, 0.16),
  };
}

/**
 * 3. Launchpad (Keystone) Routine — confound-safe cross-habit lift on Focus completion.
 * Uses strictly closed unpaused days and rejects pure lockstep all-or-nothing days.
 */
function launchpadRoutineInsight(bundle: GuideEvidenceBundle): Insight | null {
  const days = bundle.closedUnpausedDays;
  if (days.length < 6) return null;

  let best: {
    seriesId: string;
    title: string;
    withRate: number;
    withoutRate: number;
    sample: number;
    lift: number;
    routineFirstDays: number;
  } | null = null;

  for (const [seriesId, info] of bundle.seriesLatest) {
    if (info.isPaused || info.role !== "routine") continue;

    let withTotal = 0;
    let withFocus = 0;
    let withWhereOtherMissed = 0;
    let withoutTotal = 0;
    let withoutFocus = 0;
    let withoutWhereOtherDone = 0;
    let routineFirstDays = 0;
    let focusFirstDays = 0;

    for (const d of days) {
      const focusPresent = d.focusDone > 0 || d.focusMissed > 0;
      if (!focusPresent) continue;

      if (d.completedSeriesIds.has(seriesId)) {
        withTotal += 1;
        if (d.focusDone > 0) withFocus += 1;
        if (d.routineMissed > 0) withWhereOtherMissed += 1;
        if (
          !d.hasClusteredTimestamps &&
          d.earliestRoutineMs !== null &&
          d.earliestFocusMs !== null
        ) {
          if (d.earliestRoutineMs < d.earliestFocusMs) routineFirstDays += 1;
          else if (d.earliestFocusMs < d.earliestRoutineMs) focusFirstDays += 1;
        }
      } else if (d.missedSeriesIds.has(seriesId)) {
        withoutTotal += 1;
        if (d.focusDone > 0) withoutFocus += 1;
        if (d.totalCompletions > 0) withoutWhereOtherDone += 1;
      }
    }

    if (withTotal < 3 || withoutTotal < 3) continue;
    if (focusFirstDays >= 2 && focusFirstDays > routineFirstDays) continue;
    const hasNonTrivialEvidence = withWhereOtherMissed >= 1 || withoutWhereOtherDone >= 1;
    if (!hasNonTrivialEvidence) continue;

    const withRate = rate(withFocus, withTotal);
    const withoutRate = rate(withoutFocus, withoutTotal);
    const lift = withRate - withoutRate;
    if (withRate < 0.7 || lift < 0.3) continue;

    if (!best || lift * (withTotal + withoutTotal) > best.lift * best.sample) {
      best = {
        seriesId,
        title: info.title,
        withRate,
        withoutRate,
        sample: withTotal + withoutTotal,
        lift,
        routineFirstDays,
      };
    }
  }

  if (!best) return null;

  const conf = confidenceFromCount(best.sample);
  const orderNote =
    best.routineFirstDays >= 2
      ? ` You usually finish "${best.title}" before starting your focus.`
      : "";

  return {
    id: "launchpad-routine",
    category: "keystone-habit",
    categoryLabel: "Anchor Habit",
    observation: `"${best.title}" quietly predicts your best focus days.`,
    evidence: `On days you finish "${best.title}", your main focus gets done ${Math.round(best.withRate * 100)}% of the time—vs ${Math.round(best.withoutRate * 100)}% when you skip it.${orderNote}`,
    adjustment: `Do "${best.title}" first on busy days—your main focus follows it ${Math.round(best.withRate * 100)}% of the time.`,
    experiment: `Try for 7 days: keep "${best.title}" right at the start before opening your main focus.`,
    caveat:
      "Doing both together doesn't prove one causes the other—both may simply happen on calmer days.",
    ...withTier(conf),
    sampleSize: best.sample,
    fingerprint: `launchpad-routine:${best.seriesId}`,
    targetSeriesId: best.seriesId,
    actionKind: "open-tasks",
    strength: 0.76 + Math.min(best.lift * 0.25, 0.16),
  };
}

/**
 * 4. Silent Drag / Zombie Routine — unpaused routine sitting in the 5-slot cap while skipped >= 60%.
 */
function dragRoutineInsight(bundle: GuideEvidenceBundle): Insight | null {
  const blackoutDays = getMultiDayBlackoutDays(bundle);
  const resolved = bundle.resolvedOccurrences.filter(
    (o) => !(o.isUnspawned && blackoutDays.has(o.evidenceDay)),
  );
  if (resolved.length < 6) return null;

  let worst: {
    seriesId: string;
    title: string;
    missed: number;
    total: number;
    seriesRate: number;
    otherRate: number;
  } | null = null;

  for (const [seriesId, info] of bundle.seriesLatest) {
    if (info.isPaused || info.role !== "routine") continue;
    const occs = resolved.filter((o) => o.seriesId === seriesId);
    if (occs.length < 4) continue;

    const done = occs.filter((o) => o.outcome === "completed").length;
    const missed = occs.length - done;
    const seriesRate = rate(done, occs.length);
    if (seriesRate > 0.4) continue;

    const others = resolved.filter((o) => o.seriesId !== seriesId);
    if (others.length < 3) continue;
    const otherRate = rate(
      others.filter((o) => o.outcome === "completed").length,
      others.length,
    );
    const gap = otherRate - seriesRate;
    const qualifies =
      (otherRate >= 0.65 && gap >= 0.3) || (otherRate >= 0.5 && gap >= 0.45);
    if (!qualifies) continue;

    if (!worst || missed > worst.missed) {
      worst = {
        seriesId,
        title: info.title,
        missed,
        total: occs.length,
        seriesRate,
        otherRate,
      };
    }
  }

  if (!worst) return null;
  const conf = confidenceFromCount(worst.total);

  return {
    id: "drag-routine",
    category: "schedule-drift",
    categoryLabel: "List Weight",
    observation: `"${worst.title}" may be weighing down your daily list.`,
    evidence: `Skipped ${worst.missed} of ${worst.total} recent times, while your other tasks sit at ${Math.round(worst.otherRate * 100)}%.`,
    adjustment: `Pause "${worst.title}" for a week so an unchecked item stops crowding your day.`,
    experiment: `Try for 7 days: pause "${worst.title}" and see if your daily list feels lighter.`,
    caveat: `If you already do "${worst.title}" offline without checking it off, pause it or ignore this.`,
    ...withTier(conf),
    sampleSize: worst.total,
    fingerprint: `drag-routine:${worst.seriesId}`,
    targetSeriesId: worst.seriesId,
    dedupeGroup: `series-friction:${worst.seriesId}`,
    actionKind: "pause-series",
    ratio: { value: worst.missed, total: worst.total },
    strength: 0.82 + Math.min((worst.otherRate - worst.seriesRate) * 0.2, 0.14),
  };
}

/**
 * 5. Inverted Priority Avoidance:
 * Only surfaces when Optional/Important beats Essential by >= 20% (exposes emotional avoidance).
 */
function priorityAvoidanceInsight(bundle: GuideEvidenceBundle): Insight | null {
  const resolved = bundle.resolvedOccurrences;
  const essential = resolved.filter((o) => o.priority === "Essential");
  if (essential.length < 4) return null;

  const essRate = rate(
    essential.filter((o) => o.outcome === "completed").length,
    essential.length,
  );

  const candidates = [
    { label: "Optional" as const, items: resolved.filter((o) => o.priority === "Optional") },
    { label: "Important" as const, items: resolved.filter((o) => o.priority === "Important") },
  ].filter((c) => c.items.length >= 4);

  let comparison: { label: "Optional" | "Important"; items: EvidenceOccurrence[]; compRate: number; gap: number } | null = null;
  for (const c of candidates) {
    const compRate = rate(
      c.items.filter((o) => o.outcome === "completed").length,
      c.items.length,
    );
    const gap = compRate - essRate;
    if (gap >= 0.2 && (!comparison || gap > comparison.gap)) {
      comparison = { ...c, compRate, gap };
    }
  }
  if (!comparison) return null;

  const compRate = comparison.compRate;
  const gap = comparison.gap;
  const total = essential.length + comparison.items.length;
  const conf = confidenceFromCount(total);

  return {
    id: "priority-avoidance",
    category: "priority-avoidance",
    categoryLabel: "Hidden Avoidance",
    observation: `You finish ${comparison.label} tasks (${Math.round(compRate * 100)}%) much more often than Essential ones (${Math.round(essRate * 100)}%).`,
    evidence: `Across ${total} tasks, easier ${comparison.label.toLowerCase()} wins keep getting checked off while Essential tasks stall.`,
    adjustment:
      "Notice if 'Essential' adds extra pressure. Write down just the first tiny physical step of your Essential task—or change its tag if it isn't truly essential.",
    experiment: `Try for 5 days: spend 5 rough minutes on your Essential task before clearing any ${comparison.label.toLowerCase()} ones.`,
    caveat: `${comparison.label} tasks are often quicker to tick off—ignore this if your Essential tasks were bigger offline work.`,
    ...withTier(conf),
    sampleSize: total,
    fingerprint: `priority-avoidance:${comparison.label}`,
    actionKind: "open-tasks",
    strength: 0.75 + Math.min(gap * 0.25, 0.16),
  };
}

/**
 * 6. Post-Win Coasting — misses clustered immediately after 3+ consecutive green days.
 */
function postWinCoastingInsight(bundle: GuideEvidenceBundle): Insight | null {
  const days = bundle.closedUnpausedDays;
  if (days.length < 8) return null;

  let goodRun = 0;
  let afterRunTotal = 0;
  let afterRunBlank = 0;
  let afterShortTotal = 0;
  let afterShortBlank = 0;

  for (let i = 0; i < days.length - 1; i++) {
    const curr = days[i];
    const next = days[i + 1];

    if (curr.totalCompletions > 0) {
      if (i > 0 && diffCalendarDays(days[i - 1].dateStr, curr.dateStr) === 1) {
        goodRun += 1;
      } else {
        goodRun = 1;
      }
    } else {
      goodRun = 0;
    }

    if (diffCalendarDays(curr.dateStr, next.dateStr) !== 1) continue;
    if (!next.isScheduledDay) continue;

    if (goodRun >= 3) {
      afterRunTotal += 1;
      if (next.totalCompletions === 0) afterRunBlank += 1;
    } else if (goodRun >= 1) {
      afterShortTotal += 1;
      if (next.totalCompletions === 0) afterShortBlank += 1;
    }
  }

  if (afterRunTotal < 3 || afterShortTotal < 3) return null;
  const runBlankRate = rate(afterRunBlank, afterRunTotal);
  const shortBlankRate = rate(afterShortBlank, afterShortTotal);
  const gap = runBlankRate - shortBlankRate;
  if (runBlankRate < 0.45 || gap < 0.2) return null;

  const conf = confidenceFromCount(afterRunTotal + afterShortTotal, days.length);
  return {
    id: "post-win-coasting",
    category: "pace-pattern",
    categoryLabel: "After Good Runs",
    observation: "Your misses tend to follow a 3+ day good run.",
    evidence: `After 3+ active days in a row, the next scheduled day went blank ${Math.round(runBlankRate * 100)}% of the time—vs ${Math.round(shortBlankRate * 100)}% after shorter runs.`,
    adjustment:
      "On Day 4 after 3 good days, plan just half your usual list instead of pushing for another full day.",
    experiment: "Try for 7 days: keep Day 4 intentionally light after 3 active days in a row.",
    caveat:
      "If you take a planned rest day every 3–4 days, mark those breaks so they don't look like slips.",
    ...withTier(conf),
    sampleSize: afterRunTotal + afterShortTotal,
    fingerprint: "post-win-coasting",
    actionKind: "open-tasks",
    ratio: { value: afterRunBlank, total: afterRunTotal },
    strength: 0.75 + Math.min(gap * 0.25, 0.15),
  };
}

/**
 * 7. Focus Balance — routine-first procrastination / small tasks crowding out Primary Focus.
 */
function focusBalanceInsight(bundle: GuideEvidenceBundle): Insight | null {
  const resolved = bundle.resolvedOccurrences;
  const focus = resolved.filter((o) => o.role === "focus");
  const routines = resolved.filter((o) => o.role === "routine");

  const crowdedDays = Array.from(bundle.dailyMap.values()).filter(
    (d) => !d.isPaused && d.routinesWithoutFocus,
  ).length;

  let routineFirstDays = 0;
  let focusFirstDays = 0;
  for (const d of bundle.dailyMap.values()) {
    if (d.isPaused || d.hasClusteredTimestamps) continue;
    if (d.earliestRoutineMs !== null && d.earliestFocusMs !== null) {
      if (d.earliestRoutineMs < d.earliestFocusMs) routineFirstDays += 1;
      else focusFirstDays += 1;
    }
  }

  const hasRateGap =
    focus.length >= 2 &&
    routines.length >= 3 &&
    rate(routines.filter((o) => o.outcome === "completed").length, routines.length) -
      rate(focus.filter((o) => o.outcome === "completed").length, focus.length) >=
      0.25;

  const hasCrowdingPattern = crowdedDays >= 2;
  if (!hasRateGap && !hasCrowdingPattern) return null;

  const focusRate = rate(
    focus.filter((o) => o.outcome === "completed").length,
    focus.length,
  );
  const routineRate = rate(
    routines.filter((o) => o.outcome === "completed").length,
    routines.length,
  );

  const evidence = hasCrowdingPattern
    ? `On ${crowdedDays} days you finished 2+ small routines while your main focus stayed undone (${Math.round(focusRate * 100)}% focus vs ${Math.round(routineRate * 100)}% routines overall).`
    : `${Math.round(focusRate * 100)}% on your main focus vs ${Math.round(routineRate * 100)}% on routines.`;

  const gap = Math.max(0.25, routineRate - focusRate);
  const sample = Math.max(focus.length + routines.length, crowdedDays * 2);
  const conf = confidenceFromCount(sample);

  return {
    id: "focus-balance",
    category: "focus-balance",
    categoryLabel: "Focus Balance",
    observation:
      hasCrowdingPattern || routineFirstDays >= focusFirstDays + 2
        ? "Small routines are crowding out your main focus."
        : "Small routines are getting done more often than your main focus.",
    evidence,
    adjustment:
      "Start your main focus before opening the routine checklist so easy wins don't steal your best energy.",
    experiment:
      "Try for 5 days: open the day with one small block on your main focus before checking any routine.",
    caveat:
      "If you worked on your main focus offline without checking it off—or tapped everything done at once—ignore this.",
    ...withTier(conf),
    sampleSize: sample,
    fingerprint: "focus-balance",
    dedupeGroup: "focus-vs-routine",
    actionKind: "focus-first",
    strength: Math.min(0.92, gap * Math.min(Math.max(focus.length, crowdedDays) / 5, 1) + 0.16),
  };
}

/**
 * 8. Weekday vs. Weekend Rhythm Split (Mon–Fri vs Sat–Sun, >=4 each, >=30% gap).
 */
function weekdayWeekendSplitInsight(bundle: GuideEvidenceBundle): Insight | null {
  const resolved = bundle.resolvedOccurrences;
  const weekdayOccs = resolved.filter((o) => o.activeWeekday >= 1 && o.activeWeekday <= 5);
  const weekendOccs = resolved.filter((o) => o.activeWeekday === 0 || o.activeWeekday === 6);

  if (weekdayOccs.length < 4 || weekendOccs.length < 4) return null;

  const weekdayRate = rate(
    weekdayOccs.filter((o) => o.outcome === "completed").length,
    weekdayOccs.length,
  );
  const weekendRate = rate(
    weekendOccs.filter((o) => o.outcome === "completed").length,
    weekendOccs.length,
  );
  const gap = weekdayRate - weekendRate;
  if (Math.abs(gap) < 0.3) return null;

  const total = weekdayOccs.length + weekendOccs.length;
  const conf = confidenceFromCount(total);
  const wkPct = Math.round(weekdayRate * 100);
  const wePct = Math.round(weekendRate * 100);

  const weakSide = gap > 0 ? weekendOccs : weekdayOccs;
  const bySeries = new Map<string, number>();
  for (const occ of weakSide) {
    if (
      occ.outcome === "missed" &&
      occ.seriesId &&
      !bundle.seriesLatest.get(occ.seriesId)?.isPaused
    ) {
      bySeries.set(occ.seriesId, (bySeries.get(occ.seriesId) ?? 0) + 1);
    }
  }
  let topSeriesId: string | undefined;
  let topSeriesMisses = 0;
  for (const [sid, cnt] of bySeries) {
    if (cnt > topSeriesMisses) {
      topSeriesMisses = cnt;
      topSeriesId = sid;
    }
  }

  return gap > 0
    ? {
        id: "weekday-weekend-split",
        category: "energy-rhythm",
        categoryLabel: "Weekend Shift",
        observation: `Your rhythm holds on weekdays (${wkPct}%), then drops on weekends (${wePct}%).`,
        evidence: `${weekdayOccs.filter((o) => o.outcome === "completed").length} of ${weekdayOccs.length} Mon–Fri tasks finished vs ${weekendOccs.filter((o) => o.outcome === "completed").length} of ${weekendOccs.length} on Sat–Sun.`,
        adjustment:
          "Weekends lack workday cues. Trim Sat–Sun routines down to just the ones that naturally fit your weekend.",
        experiment: "Try for 2 weekends: keep only 1 light weekend routine so Sat–Sun feels effortless.",
        caveat: `Based on ${total} scheduled checks—ignore if recent weekends had unusual travel or events.`,
        ...withTier(conf),
        sampleSize: total,
        fingerprint: "weekday-weekend-split:weekend-drop",
        targetSeriesId: topSeriesId,
        dedupeGroup: "weekly-rhythm",
        actionKind: "rebalance",
        strength: 0.74 + Math.min(Math.abs(gap) * 0.25, 0.16),
      }
    : {
        id: "weekday-weekend-split",
        category: "energy-rhythm",
        categoryLabel: "Workweek Load",
        observation: `You finish more on weekends (${wePct}%) than during the workweek (${wkPct}%).`,
        evidence: `${weekendOccs.filter((o) => o.outcome === "completed").length} of ${weekendOccs.length} Sat–Sun tasks finished vs ${weekdayOccs.filter((o) => o.outcome === "completed").length} of ${weekdayOccs.length} Mon–Fri.`,
        adjustment:
          "Workday busyness is squeezing your weekday list—shift heavier routines to weekends and keep Mon–Fri lean.",
        experiment: "Try for 7 days: drop 1 routine off Mon–Fri and move deeper work to Sat–Sun.",
        caveat: `Based on ${total} scheduled checks—ignore if recent weekdays were unusually packed.`,
        ...withTier(conf),
        sampleSize: total,
        fingerprint: "weekday-weekend-split:weekday-drop",
        targetSeriesId: topSeriesId,
        dedupeGroup: "weekly-rhythm",
        actionKind: "rebalance",
        strength: 0.74 + Math.min(Math.abs(gap) * 0.25, 0.16),
      };
}

/**
 * 9. Midweek Battery Crash — Mon–Tue reliability vs Thu–Sun drop (only when Thu–Sun had scheduled tasks).
 */
function midweekCrashInsight(bundle: GuideEvidenceBundle): Insight | null {
  const earlyOccs = bundle.resolvedOccurrences.filter(
    (o) => o.activeWeekday === 1 || o.activeWeekday === 2,
  );
  const lateOccs = bundle.resolvedOccurrences.filter(
    (o) =>
      o.activeWeekday === 4 ||
      o.activeWeekday === 5 ||
      o.activeWeekday === 6 ||
      o.activeWeekday === 0,
  );

  if (earlyOccs.length < 4 || lateOccs.length < 4) return null;

  const earlyRate = rate(
    earlyOccs.filter((o) => o.outcome === "completed").length,
    earlyOccs.length,
  );
  const lateRate = rate(
    lateOccs.filter((o) => o.outcome === "completed").length,
    lateOccs.length,
  );
  const gap = earlyRate - lateRate;
  if (earlyRate < 0.7 || gap < 0.28) return null;

  const total = earlyOccs.length + lateOccs.length;
  const conf = confidenceFromCount(total);

  return {
    id: "midweek-crash",
    category: "energy-rhythm",
    categoryLabel: "Weekly Energy",
    observation: "Your pace starts strong early week, then drops after Wednesday.",
    evidence: `${Math.round(earlyRate * 100)}% finished Mon–Tue vs ${Math.round(lateRate * 100)}% Thu–Sun across ${total} logged tasks.`,
    adjustment: "Trim 1 or 2 routines off Thu–Sat so late-week days match your real energy.",
    experiment:
      "Try for 7 days: drop optional routines on Thursday and Friday to keep your main focus steady.",
    caveat: `Based on ${total} scheduled checks—ignore if recent late weeks had unusual travel or events.`,
    ...withTier(conf),
    sampleSize: total,
    fingerprint: "midweek-crash:thu-sun",
    dedupeGroup: "weekly-rhythm",
    actionKind: "rebalance",
    strength: 0.71 + Math.min(gap * 0.3, 0.16),
  };
}

/**
 * 10. Late-Night Rescue -> Next-Day Lag (excludes burst/widget timestamps + off-days).
 */
function lateNightHangoverInsight(bundle: GuideEvidenceBundle): Insight | null {
  if (bundle.isMostlyBatched) return null;
  const days = bundle.closedUnpausedDays;
  if (days.length < 7) return null;

  let latePairs = 0;
  let lateNextBlank = 0;
  let earlierPairs = 0;
  let earlierNextBlank = 0;

  for (let i = 0; i < days.length - 1; i++) {
    const curr = days[i];
    const next = days[i + 1];
    if (diffCalendarDays(curr.dateStr, next.dateStr) !== 1) continue;
    if (!next.isScheduledDay) continue;
    if (
      curr.totalCompletions === 0 ||
      curr.hasClusteredTimestamps ||
      curr.latestCompletionLogicalHour === null
    ) {
      continue;
    }

    if (curr.latestCompletionLogicalHour >= 21.5) {
      latePairs += 1;
      if (next.totalCompletions === 0) lateNextBlank += 1;
    } else if (curr.latestCompletionLogicalHour < 20.5) {
      earlierPairs += 1;
      if (next.totalCompletions === 0) earlierNextBlank += 1;
    }
  }

  if (latePairs < 3 || earlierPairs < 3) return null;
  const lateBlankRate = rate(lateNextBlank, latePairs);
  const earlierBlankRate = rate(earlierNextBlank, earlierPairs);
  const gap = lateBlankRate - earlierBlankRate;
  if (lateBlankRate < 0.5 || gap < 0.25) return null;

  const conf = confidenceFromCount(latePairs + earlierPairs, days.length);
  return {
    id: "late-night-hangover",
    category: "energy-rhythm",
    categoryLabel: "Late Check-Offs",
    observation: "Late-night finishes are often followed by an empty next day.",
    evidence: `After ${latePairs} days finished after 9:30 PM, the next scheduled day stayed empty ${Math.round(lateBlankRate * 100)}% of the time—vs ${Math.round(earlierBlankRate * 100)}% after earlier days.`,
    adjustment:
      "Wrap up one small step earlier in the day instead of saving the whole list for late night.",
    experiment:
      "Try for 5 days: finish just your main focus before dinner and leave routines optional at night.",
    caveat:
      "This reads when tasks were checked off—if you worked earlier and tapped done before bed or on the widget, ignore this.",
    ...withTier(conf),
    sampleSize: latePairs + earlierPairs,
    fingerprint: "late-night-hangover",
    actionKind: "open-tasks",
    ratio: { value: lateNextBlank, total: latePairs },
    strength: 0.7 + Math.min(gap * 0.28, 0.16),
  };
}

/**
 * 11. Comeback Pattern:
 * Across >=3 multi-day gaps (>=2 scheduled blank days), identifies the user's reliable restart trigger.
 */
function comebackPatternInsight(bundle: GuideEvidenceBundle): Insight | null {
  const closedAll = bundle.allClosedDays;
  const todayEv = bundle.dailyMap.get(bundle.todayStr);
  const timeline =
    todayEv &&
    !todayEv.isPaused &&
    todayEv.totalCompletions > 0 &&
    todayEv.dateStr > (closedAll[closedAll.length - 1]?.dateStr ?? "")
      ? [...closedAll, todayEv]
      : closedAll;

  if (timeline.length < 8) return null;

  const comebacks: Array<{
    dateStr: string;
    seriesIds: Set<string>;
    focusDone: number;
    routineDone: number;
    totalCompletions: number;
    nextDayActive: boolean | null;
  }> = [];

  let blankRun = 0;
  let seenCompletion = false;
  for (let i = 0; i < timeline.length; i++) {
    const curr = timeline[i];
    if (curr.isPaused) {
      blankRun = 0;
      continue;
    }
    if (!curr.isScheduledDay) continue;
    if (curr.totalCompletions === 0) {
      if (seenCompletion) blankRun += 1;
      continue;
    }
    if (seenCompletion && blankRun >= 2) {
      let next: (typeof timeline)[number] | null = null;
      for (let j = i + 1; j < timeline.length; j++) {
        if (timeline[j].isPaused) break;
        if (timeline[j].isScheduledDay) {
          next = timeline[j];
          break;
        }
      }
      comebacks.push({
        dateStr: curr.dateStr,
        seriesIds: curr.completedSeriesIds,
        focusDone: curr.focusDone,
        routineDone: curr.routineDone,
        totalCompletions: curr.totalCompletions,
        nextDayActive: next ? next.totalCompletions > 0 : null,
      });
    }
    seenCompletion = true;
    blankRun = 0;
  }

  if (comebacks.length < 3) return null;

  const seriesCounts = new Map<string, number>();
  for (const cb of comebacks) {
    for (const sid of cb.seriesIds) {
      seriesCounts.set(sid, (seriesCounts.get(sid) ?? 0) + 1);
    }
  }
  let topSeries: { id: string; title: string; count: number } | null = null;
  for (const [sid, count] of seriesCounts) {
    const info = bundle.seriesLatest.get(sid);
    if (!info || info.isPaused) continue;
    if (count / comebacks.length >= 0.67 && (!topSeries || count > topSeries.count)) {
      topSeries = { id: sid, title: info.title, count };
    }
  }

  const conf = confidenceFromCount(comebacks.length * 2);
  if (topSeries) {
    return {
      id: "comeback-pattern",
      category: "comeback",
      categoryLabel: "Your Restart Key",
      observation: `After a quiet stretch, "${topSeries.title}" is usually what brings you back.`,
      evidence: `In ${topSeries.count} of your ${comebacks.length} restarts after 2+ blank days, you led with "${topSeries.title}".`,
      adjustment: `Next time life interrupts your week, skip rebuilding the whole list and just start with "${topSeries.title}".`,
      caveat: `Based on ${comebacks.length} multi-day breaks in your logs—ignore if you had offline restarts.`,
      ...withTier(conf),
      sampleSize: comebacks.length,
      fingerprint: `comeback-pattern:series:${topSeries.id}`,
      targetSeriesId: topSeries.id,
      actionKind: "open-tasks",
      ratio: { value: topSeries.count, total: comebacks.length },
      strength: 0.77,
    };
  }

  const lightComebacks = comebacks.filter((c) => c.totalCompletions <= 2);
  if (lightComebacks.length / comebacks.length >= 0.67) {
    const withFollowup = lightComebacks.filter((c) => c.nextDayActive !== null);
    const followupHits = withFollowup.filter((c) => c.nextDayActive).length;
    const followNote =
      withFollowup.length >= 2 && followupHits / withFollowup.length >= 0.5
        ? ` On ${followupHits} of those ${withFollowup.length} returns, you kept going the next day too.`
        : "";
    return {
      id: "comeback-pattern",
      category: "comeback",
      categoryLabel: "Your Restart Key",
      observation:
        "You bounce back from breaks by starting light (1–2 tasks), not catching up all at once.",
      evidence: `${lightComebacks.length} of your ${comebacks.length} restarts began with 1–2 small steps.${followNote}`,
      adjustment:
        "Keep that instinct: after any missed stretch, pick just 1 easy win and let tomorrow handle the rest.",
      caveat: `Based on ${comebacks.length} multi-day gaps in your history.`,
      ...withTier(conf),
      sampleSize: comebacks.length,
      fingerprint: "comeback-pattern:light",
      actionKind: "open-tasks",
      ratio: { value: lightComebacks.length, total: comebacks.length },
      strength: 0.74,
    };
  }

  const focusComebacks = comebacks.filter((c) => c.focusDone > 0).length;
  if (focusComebacks / comebacks.length >= 0.67) {
    return {
      id: "comeback-pattern",
      category: "comeback",
      categoryLabel: "Your Restart Key",
      observation: "After a quiet stretch, knocking out your main focus is what usually restarts you.",
      evidence: `${focusComebacks} of your ${comebacks.length} restarts began with a completed main focus task.`,
      adjustment:
        "When returning from a break, go straight to one small piece of your main focus and ignore small clutter.",
      caveat: `Based on ${comebacks.length} multi-day gaps in your history.`,
      ...withTier(conf),
      sampleSize: comebacks.length,
      fingerprint: "comeback-pattern:focus",
      actionKind: "focus-first",
      ratio: { value: focusComebacks, total: comebacks.length },
      strength: 0.74,
    };
  }

  return null;
}

/**
 * 12. Within-Role Broad-Title Friction:
 * Strictly compares Focus-only OR one-shot-only tasks so role difficulty never confounds wording clarity.
 */
function isBroadVagueTitle(title: string): boolean {
  const trimmed = title.trim();
  if (!trimmed) return false;
  if (/\d/.test(trimmed)) return false;
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (
    words.length >= 2 &&
    /\b(one|two|three|four|five|half|single|first|intro|paragraph|sentence|email|reply|message|summary|checklist|note|card)\b/i.test(
      trimmed,
    )
  ) {
    return false;
  }
  if (/\s+(and|&|\+|\/)\s+|,|;/i.test(trimmed)) return true;
  return words.length <= 4;
}

function broadTaskFrictionInsight(bundle: GuideEvidenceBundle): Insight | null {
  const evalRole = (
    items: EvidenceOccurrence[],
    roleWord: "focus" | "one-shot",
  ): Insight | null => {
    const broad = items.filter((o) => isBroadVagueTitle(o.title));
    const concrete = items.filter((o) => !isBroadVagueTitle(o.title));
    if (broad.length < 3 || concrete.length < 3) return null;

    const broadMissed = broad.filter((o) => o.outcome === "missed").length;
    if (broadMissed < 3) return null;

    const broadRate = rate(broad.length - broadMissed, broad.length);
    const concreteRate = rate(
      concrete.filter((o) => o.outcome === "completed").length,
      concrete.length,
    );
    const gap = concreteRate - broadRate;
    if (gap < 0.25) return null;

    const total = broad.length + concrete.length;
    const conf = confidenceFromCount(total);
    const roleLabel = roleWord === "focus" ? "main focus" : "one-off";
    const roleTitle = roleWord === "focus" ? "Main focus" : "One-off";

    return {
      id: "broad-task-friction",
      category: "schedule-drift",
      categoryLabel: "Task Clarity",
      observation: `Open-ended ${roleLabel} tasks stall more often than sized ones.`,
      evidence: `${roleTitle} tasks without a clear size or time finished ${Math.round(broadRate * 100)}% of the time, vs ${Math.round(concreteRate * 100)}% when a concrete size or number was named (${total} tasks).`,
      adjustment: `Give your next ${roleLabel} task a clear edge before starting—like "20 mins" or "1 section" instead of a big label.`,
      experiment: `Try for 7 days: add a clear number or stopping point to any open-ended ${roleLabel} task before saving it.`,
      caveat: `Compares ${roleLabel} tasks only against other ${roleLabel} tasks—ignore if the sized ones happened to be easier work.`,
      ...withTier(conf),
      sampleSize: total,
      fingerprint: `broad-task-friction:${roleWord}`,
      actionKind: "shrink-task",
      ratio: { value: broadMissed, total: broad.length },
      strength: 0.71 + Math.min(gap * 0.25, 0.16),
    };
  };

  const focusOnly = bundle.resolvedOccurrences.filter((o) => o.role === "focus");
  const focusRes = evalRole(focusOnly, "focus");
  if (focusRes) return focusRes;

  const oneShotsOnly = bundle.resolvedOccurrences.filter(
    (o) => o.role === "routine" && !o.seriesId,
  );
  return evalRole(oneShotsOnly, "one-shot");
}

/**
 * 13. Silent Deferral Loop — tasks pushed via scheduledFor still go unfinished.
 */
function silentDeferralInsight(bundle: GuideEvidenceBundle): Insight | null {
  const deferredResolved = bundle.resolvedOccurrences.filter((o) => o.wasDeferred);
  if (deferredResolved.length < 3) return null;

  const missedDeferred = deferredResolved.filter((o) => o.outcome === "missed").length;
  if (deferredResolved.length === 3 && missedDeferred < 3) return null;

  const missRate = rate(missedDeferred, deferredResolved.length);
  if (missRate < 0.55) return null;

  const conf = confidenceFromCount(deferredResolved.length);
  return {
    id: "silent-deferral-loop",
    category: "schedule-drift",
    categoryLabel: "Postponed Tasks",
    observation: "Moving a task to tomorrow rarely helps it get done.",
    evidence: `${missedDeferred} of ${deferredResolved.length} postponed tasks still went unfinished.`,
    adjustment:
      "When you're tempted to push a task to tomorrow, rewrite it into its smallest first physical action right now—or drop it.",
    experiment: "Try for 7 days: halve or rename any task you are about to push to tomorrow.",
    caveat: "Ignore this if you intentionally moved routines aside during a busy stretch or trip.",
    ...withTier(conf),
    sampleSize: deferredResolved.length,
    fingerprint: "silent-deferral-loop",
    actionKind: "shrink-task",
    ratio: { value: missedDeferred, total: deferredResolved.length },
    strength: 0.68 + Math.min(missRate * 0.18, 0.16),
  };
}

/**
 * 14. Quiet Flex-Bank Drain (Upgraded All-Green Grid Without Goal Progress):
 * Shows how non-goal routines can keep your grid green while quietly draining extra days.
 */
function allGreenNoGoalInsight(bundle: GuideEvidenceBundle): Insight | null {
  const closedDays = bundle.closedUnpausedDays;
  if (closedDays.length < 5) return null;

  const unlinkedOnlyDays = closedDays.filter(
    (d) =>
      d.nonGoalCompletions > 0 &&
      d.goalCompletions === 0 &&
      d.unknownGoalCompletions === 0,
  ).length;
  const goalActiveDays = closedDays.filter((d) => d.goalCompletions > 0).length;

  if (unlinkedOnlyDays < 3) return null;
  if (goalActiveDays > unlinkedOnlyDays && (!bundle.pace || bundle.pace.failedGoalQuests < 2)) {
    return null;
  }

  let flexDrainNote = "";
  if (bundle.pace && bundle.pace.failedGoalQuests > 0) {
    if (bundle.pace.horizonExtensionDays > 0) {
      flexDrainNote = ` All ${bundle.pace.bufferDaysTotal} extra days ran out and your finish date shifted +${bundle.pace.horizonExtensionDays}d.`;
    } else {
      const drained = Math.min(bundle.pace.bufferDaysTotal, bundle.pace.failedGoalQuests);
      flexDrainNote = ` That spent ${drained} of your ${bundle.pace.bufferDaysTotal} extra days even while everyday tasks stayed green.`;
    }
  }

  const conf = confidenceFromCount(closedDays.length);
  return {
    id: "all-green-no-goal",
    category: "goal-alignment",
    categoryLabel: "Goal Traction",
    observation: "Your week looks active, yet your main goal stayed untouched on several days.",
    evidence: `On ${unlinkedOnlyDays} recent days you finished everyday tasks with zero goal-linked steps (${goalActiveDays} of ${closedDays.length} days moved your goal).${flexDrainNote}`,
    adjustment:
      'Turn on "Counts toward goal" on any routine that truly serves your goal, or finish 1 goal step before everyday chores.',
    experiment: "Try for 7 days: check off 1 goal-linked step before everyday chores.",
    caveat:
      "If some of your everyday routines really do advance your goal, edit them to turn on 'Counts toward goal'.",
    ...withTier(conf),
    sampleSize: closedDays.length,
    fingerprint: "all-green-no-goal",
    dedupeGroup: "goal-alignment",
    actionKind: "link-goal",
    ratio: { value: unlinkedOnlyDays, total: closedDays.length },
    strength: 0.74 + Math.min(unlinkedOnlyDays / 10, 0.14),
  };
}

/**
 * 15. Momentum — prefers calendar-window comparisons and checks recency before cheering "up".
 */
function momentumInsight(bundle: GuideEvidenceBundle): Insight | null {
  const resolved = [...bundle.resolvedOccurrences.filter((o) => o.linkedToGoal)].sort((a, b) => {
    const dayCmp = a.evidenceDay.localeCompare(b.evidenceDay);
    return dayCmp !== 0 ? dayCmp : a.evidenceInstant.localeCompare(b.evidenceInstant);
  });
  if (resolved.length < 6) return null;

  let previous: EvidenceOccurrence[];
  let recent: EvidenceOccurrence[];

  const closedScheduled = bundle.closedUnpausedDays.filter((d) => d.isScheduledDay);
  if (closedScheduled.length >= 12) {
    const splitDay = closedScheduled[closedScheduled.length - 7].dateStr;
    const prevSlice = resolved.filter((o) => o.evidenceDay < splitDay);
    const recSlice = resolved.filter((o) => o.evidenceDay >= splitDay);
    if (prevSlice.length >= 3 && recSlice.length >= 3) {
      previous = prevSlice;
      recent = recSlice;
    } else {
      const mid = Math.floor(resolved.length / 2);
      previous = resolved.slice(0, mid);
      recent = resolved.slice(mid);
    }
  } else {
    const mid = Math.floor(resolved.length / 2);
    previous = resolved.slice(0, mid);
    recent = resolved.slice(mid);
  }

  const prevCompleted = previous.filter((o) => o.outcome === "completed").length;
  const recentCompleted = recent.filter((o) => o.outcome === "completed").length;
  const previousRate = rate(prevCompleted, previous.length);
  const recentRate = rate(recentCompleted, recent.length);
  const delta = recentRate - previousRate;
  if (Math.abs(delta) < MIN_MOMENTUM_SWING) return null;

  if (delta > 0 && bundle.lastCompletionDay && bundle.todayStr > bundle.lastCompletionDay) {
    const gap = diffCalendarDays(bundle.lastCompletionDay, bundle.todayStr);
    let silentScheduled = 0;
    for (let i = 1; i < gap; i++) {
      const dk = addDaysToDateKey(bundle.lastCompletionDay, i);
      const ev = bundle.dailyMap.get(dk);
      if (ev && !ev.isPaused && ev.isScheduledDay) silentScheduled += 1;
    }
    if (silentScheduled >= 3) return null;
  }

  const direction = delta > 0 ? "up" : "down";
  const conf = confidenceFromCount(resolved.length);
  return {
    id: "momentum",
    category: "momentum",
    categoryLabel: "Momentum",
    observation:
      delta > 0
        ? "Your goal completion rate is trending up."
        : "Your recent goal pace slowed down.",
    evidence: `${recentCompleted} of ${recent.length} recent goal tasks done, vs ${prevCompleted} of ${previous.length} earlier.`,
    adjustment:
      delta > 0
        ? "Hold this steady daily rhythm without stacking extra tasks onto your list."
        : "Make today's main goal step smaller so it fits comfortably into your day.",
    caveat: `Compares your last ${recent.length} goal steps against the ${previous.length} before—ignore if a busy week skewed one half.`,
    ...withTier(conf),
    sampleSize: resolved.length,
    fingerprint: `momentum:${direction}`,
    actionKind: "view-pace",
    comparison: {
      recentRate,
      previousRate,
      recentCompleted,
      recentTotal: recent.length,
      previousCompleted: prevCompleted,
      previousTotal: previous.length,
      delta,
    },
    strength: Math.abs(delta) * Math.min(Math.min(recent.length, previous.length) / 6, 1) + 0.1,
  };
}

/**
 * 16. Recurring Friction — misses concentrated on repeating routines (>=4 misses).
 */
function recurringFrictionInsight(bundle: GuideEvidenceBundle): Insight | null {
  const blackoutDays = getMultiDayBlackoutDays(bundle);
  const missed = bundle.resolvedOccurrences.filter(
    (o) => o.outcome === "missed" && !(o.isUnspawned && blackoutDays.has(o.evidenceDay)),
  );
  if (missed.length < 4) return null;

  const recurringMissed = missed.filter((o) => {
    if (!o.seriesId) return false;
    const info = bundle.seriesLatest.get(o.seriesId);
    return !info?.isPaused;
  });
  const share = rate(recurringMissed.length, missed.length);
  if (share < 0.6) return null;

  const bySeries = new Map<string, number>();
  for (const m of recurringMissed) {
    if (!m.seriesId) continue;
    bySeries.set(m.seriesId, (bySeries.get(m.seriesId) ?? 0) + 1);
  }
  let topSeriesId: string | undefined;
  let topCount = 0;
  for (const [sid, cnt] of bySeries) {
    if (cnt > topCount) {
      topCount = cnt;
      topSeriesId = sid;
    }
  }

  const conf = confidenceFromCount(missed.length);
  return {
    id: "recurring-friction",
    category: "recurring-friction",
    categoryLabel: "Repeating Habits",
    observation: "Most of your misses come from repeating routines.",
    evidence: `${recurringMissed.length} of your last ${missed.length} misses were daily routines.`,
    adjustment: "Drop a tough day or pause one routine that keeps getting skipped.",
    experiment:
      "Try for 7 days: drop the hardest day on your toughest routine instead of forcing all 7.",
    caveat: "Paused days are excluded—if you did these offline without opening the app, ignore this.",
    ...withTier(conf),
    sampleSize: missed.length,
    fingerprint: `recurring-friction:${topSeriesId ?? "general"}`,
    targetSeriesId: topSeriesId,
    dedupeGroup: topSeriesId ? `series-friction:${topSeriesId}` : "series-friction",
    actionKind: "rebalance",
    ratio: { value: recurringMissed.length, total: missed.length },
    strength: share * Math.min(missed.length / 8, 1) * 0.65 + 0.08,
  };
}

/**
 * 17. Goal Alignment — meaningful gap (>=25%, >=4 each) between goal-linked and unrelated tasks.
 */
function goalAlignmentInsight(bundle: GuideEvidenceBundle): Insight | null {
  const resolved = bundle.resolvedOccurrences;
  const linked = resolved.filter((o) => o.linkedToGoal);
  const unlinked = resolved.filter((o) => !o.linkedToGoal);
  if (linked.length < MIN_GOAL_ALIGNMENT_SAMPLE || unlinked.length < MIN_GOAL_ALIGNMENT_SAMPLE) {
    return null;
  }

  const linkedRate = rate(
    linked.filter((o) => o.outcome === "completed").length,
    linked.length,
  );
  const unlinkedRate = rate(
    unlinked.filter((o) => o.outcome === "completed").length,
    unlinked.length,
  );
  const gap = linkedRate - unlinkedRate;
  if (Math.abs(gap) < 0.25) return null;

  const conf = confidenceFromCount(linked.length + unlinked.length);
  return gap < 0
    ? {
        id: "goal-alignment",
        category: "goal-alignment",
        categoryLabel: "Goal Steps",
        observation: "Goal tasks are harder to finish than everyday tasks.",
        evidence: `${Math.round(linkedRate * 100)}% on goal tasks vs ${Math.round(unlinkedRate * 100)}% elsewhere.`,
        adjustment: "Break goal steps into smaller 30–45 minute daily blocks.",
        experiment: "Try for 7 days: shrink your daily goal step to one clear 30-minute block.",
        caveat: "Smaller routines naturally check off faster than deep goal steps.",
        ...withTier(conf),
        sampleSize: linked.length + unlinked.length,
        fingerprint: "goal-alignment:linked-harder",
        dedupeGroup: "goal-alignment",
        actionKind: "review-goal",
        strength:
          Math.abs(gap) * Math.min(Math.min(linked.length, unlinked.length) / 8, 1) + 0.08,
      }
    : {
        id: "goal-alignment",
        category: "goal-alignment",
        categoryLabel: "Goal Steps",
        observation: "You finish goal tasks more reliably than unrelated tasks.",
        evidence: `${Math.round(linkedRate * 100)}% on goal tasks vs ${Math.round(unlinkedRate * 100)}% elsewhere.`,
        adjustment: "Keep tying your daily work directly to your main goal.",
        caveat: `Based on ${linked.length + unlinked.length} logged tasks.`,
        ...withTier(conf),
        sampleSize: linked.length + unlinked.length,
        fingerprint: "goal-alignment:linked-stronger",
        dedupeGroup: "goal-alignment",
        actionKind: "review-goal",
        strength: Math.abs(gap) * Math.min(Math.min(linked.length, unlinked.length) / 8, 1),
      };
}

export function deriveDedupedInsightsFromBundle(bundle: GuideEvidenceBundle): Insight[] {
  // Quiet restraint during cold-start Days 1-3 with thin evidence (<4 resolved AND <4 closed days)
  if (bundle.resolvedOccurrences.length < 4 && bundle.closedUnpausedDays.length < 4) {
    return [];
  }

  const builders: Array<(b: GuideEvidenceBundle) => Insight | null> = [
    offBaselineStretchInsight,
    reserveTurnaroundInsight,
    bingeHangoverInsight,
    launchpadRoutineInsight,
    postWinCoastingInsight,
    priorityAvoidanceInsight,
    focusBalanceInsight,
    dragRoutineInsight,
    weekdayWeekendSplitInsight,
    midweekCrashInsight,
    comebackPatternInsight,
    broadTaskFrictionInsight,
    lateNightHangoverInsight,
    silentDeferralInsight,
    allGreenNoGoalInsight,
    momentumInsight,
    recurringFrictionInsight,
    goalAlignmentInsight,
  ];

  const rawInsights: Insight[] = [];
  for (const build of builders) {
    try {
      const res = build(bundle);
      if (res) rawInsights.push(res);
    } catch {
      /* ignore individual rule error */
    }
  }

  rawInsights.sort((a, b) => b.strength - a.strength);

  // Deduplicate insights sharing the same dedupeGroup BEFORE dismissal filtering
  // so dismissing a strong insight never surfaces a redundant weaker twin.
  const seenGroups = new Set<string>();
  const deduped: Insight[] = [];
  for (const ins of rawInsights) {
    if (ins.dedupeGroup) {
      if (seenGroups.has(ins.dedupeGroup)) continue;
      seenGroups.add(ins.dedupeGroup);
    }
    deduped.push(ins);
  }
  return deduped;
}

export function deriveInsights(
  quests: Quest[],
  options?: InsightContextOptions,
): Insight[] {
  const safeQuests = Array.isArray(quests) ? quests.filter(Boolean) : [];
  const hasCompletions = Array.isArray(options?.completions) && options.completions.length > 0;
  if (safeQuests.length === 0 && !hasCompletions) return [];

  const bundle = reconstructGuideEvidence(safeQuests, options?.timezone, options);
  return deriveDedupedInsightsFromBundle(bundle).filter(
    (ins) => !isDismissedItem(ins.id, ins.fingerprint, options),
  );
}

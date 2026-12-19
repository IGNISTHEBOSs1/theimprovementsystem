import type { Quest, QuestPriority } from "@/types/quest";
import { toServerLocalDate } from "@/lib/serverTime";

// Founder Decision (Trajectory completeness chunk, backfill option ii):
// resolvedAt exists only on Quests resolved after the field was
// introduced. For Quests resolved before that (or any resolved Quest
// that somehow lacks it), fall back to createdAt — exactly today's
// existing behavior, made explicit rather than silently assumed. This is
// a read-time fallback only; no retroactive DB write is made to old
// records.
export function deriveResolvedAt(quest?: Quest | null): string {
  if (!quest) return new Date().toISOString();
  return quest.resolvedAt ?? quest.createdAt ?? new Date().toISOString();
}


export interface CadenceDay {
  dateStr: string;
  dayLabel: string;
  isToday: boolean;
  completed: boolean;
}

// Founder Decision (Godly UI inspiration — (Not Boring) Habits 7-day rhythm):
// Derives the last 7 calendar days ending today with real completion
// status from resolvedAt data. Zero synthetic points, honest computation.
export function deriveWeeklyCadence(quests: Quest[], todayStr: string, timezone: string): CadenceDay[] {
  if (!todayStr || typeof todayStr !== "string") return [];

  const validQuests = Array.isArray(quests) ? quests.filter((q) => q && q.completed) : [];
  const completedDates = new Set(
    validQuests.map((q) => {
      const resolved = deriveResolvedAt(q);
      const parsed = new Date(resolved);
      return toServerLocalDate(parsed, timezone).dateStr;
    }),
  );

  const days: CadenceDay[] = [];
  const weekdayInitials = ["S", "M", "T", "W", "T", "F", "S"];

  for (let i = 6; i >= 0; i--) {
    const cursor = new Date(`${todayStr}T12:00:00Z`);
    if (isNaN(cursor.getTime())) continue;
    cursor.setUTCDate(cursor.getUTCDate() - i);
    const dateStr = cursor.toISOString().split("T")[0];
    const dayOfWeek = cursor.getUTCDay();
    days.push({
      dateStr,
      dayLabel: weekdayInitials[dayOfWeek],
      isToday: i === 0,
      completed: completedDates.has(dateStr),
    });
  }

  return days;
}

export interface TrajectoryPoint {
  // Cumulative position after this evidence point.
  position: number;
  // The exact Quest that produced this movement — every point on the
  // actual line must be traceable to something concrete, per the
  // Trajectory Engine's core requirement. Never synthesized.
  quest: Quest;
  // ISO timestamp used for ordering/display. This is deriveResolvedAt(quest)
  // — the true resolution instant when available, falling back to
  // createdAt for Quests resolved before that field existed (see
  // deriveResolvedAt above).
  timestamp: string;
  outcome: "completed" | "failed";
}

export interface TrajectoryResult {
  // Chronological cumulative result of resolved, Goal-linked evidence.
  // Empty array when there is no such evidence — callers must not
  // fabricate a starting point or a fake line when this is empty.
  actual: TrajectoryPoint[];
  // The positive reference path: what the same evidence sequence would
  // look like if every one of those Quests had been completed instead of
  // however it actually resolved. Same length and same x-positions as
  // actual, by construction — always +1 at each step.
  intended: TrajectoryPoint[];
  // Convenience — same as the last actual point's position, or 0 if
  // there is no evidence yet. Not a separate calculation.
  currentPosition: number;
}

export interface GoalStats {
  // Every Quest ever linked to the active primary goal, regardless of
  // resolution state — includes still-active ones. Distinct from
  // trajectory's "evidence," which is resolved-only.
  linked: number;
  completed: number;
  failed: number;
}

// Matching rule: A quest belongs to the active goal if Boolean(q.linkedToGoal) is true
// AND (!activeGoalName || !q.goalName || q.goalName.trim().toLowerCase() === activeGoalName.trim().toLowerCase()).
export function isLinkedToActiveGoal(quest?: Quest | null, activeGoalName?: string | null): boolean {
  if (!quest || !quest.linkedToGoal) return false;
  if (!activeGoalName || !quest.goalName) return true;
  return quest.goalName.trim().toLowerCase() === activeGoalName.trim().toLowerCase();
}

// Founder Decision (Goal→Quest→Outcome chunk): a small, honestly-derived
// summary of what a goal has actually gotten from the user — same
// no-fabrication rule as deriveTrajectory: only counts real linkedToGoal
// Quests, scoped to the active goal when provided.
export function deriveGoalStats(quests: Quest[], activeGoalName?: string | null): GoalStats {
  const safeQuests = Array.isArray(quests) ? quests.filter(Boolean) : [];
  const linkedQuests = safeQuests.filter((q) => isLinkedToActiveGoal(q, activeGoalName));
  return {
    linked: linkedQuests.length,
    completed: linkedQuests.filter((q) => q.completed).length,
    failed: linkedQuests.filter((q) => q.failed).length,
  };
}

function toCalendarDateKey(isoTimestamp: string, timezone?: string): string {
  const parsed = new Date(isoTimestamp);
  if (!isNaN(parsed.getTime())) {
    if (timezone) {
      return toServerLocalDate(parsed, timezone).dateStr;
    }
    return parsed.toISOString().split("T")[0];
  }
  return isoTimestamp.slice(0, 10);
}

// Deterministic, evidence-based, calendar-day Trajectory Engine.
// Pure function: same quests array in, same result out, every time. No AI, no external state, no randomness.
// Multiple goal-linked completions on the same calendar day aggregate to +1 day-step so 1+5 routine setups
// cannot inflate a 90-day trajectory to finish in 15 days or burn 6 flex days in a single missed night.
export function deriveTrajectory(
  quests: Quest[],
  activeGoalName?: string | null,
  timezone?: string,
): TrajectoryResult {
  // Evidence rule: linkedToGoal === true AND (completed === true OR failed === true).
  // A Quest that is merely active or was never goal-linked contributes nothing —
  // creating a Quest never moves trajectory, only its resolution does.
  const safeQuests = Array.isArray(quests) ? quests.filter(Boolean) : [];
  const evidence = safeQuests
    .filter((q) => isLinkedToActiveGoal(q, activeGoalName) && (q.completed || q.failed))
    .sort((a, b) => (deriveResolvedAt(a) || "").localeCompare(deriveResolvedAt(b) || ""));

  const byDay = new Map<string, Quest[]>();
  for (const quest of evidence) {
    const dayKey = toCalendarDateKey(deriveResolvedAt(quest), timezone);
    const list = byDay.get(dayKey) ?? [];
    list.push(quest);
    byDay.set(dayKey, list);
  }

  let actualPosition = 0;
  let intendedPosition = 0;
  const actual: TrajectoryPoint[] = [];
  const intended: TrajectoryPoint[] = [];

  for (const dayQuests of byDay.values()) {
    const completedList = dayQuests.filter((q) => q.completed);
    const outcome: "completed" | "failed" = completedList.length > 0 ? "completed" : "failed";
    const representative =
      completedList.find((q) => q.role === "focus") ??
      completedList[completedList.length - 1] ??
      dayQuests[dayQuests.length - 1];

    // Non-punitive: +1 per completed calendar day, +0 for missed day (evidence never vanishes; plateaus).
    if (outcome === "completed") {
      actualPosition += 1;
    }
    intendedPosition = Number((intendedPosition + 1.0).toFixed(2));
    const timestamp = deriveResolvedAt(representative);

    actual.push({ position: actualPosition, quest: representative, timestamp, outcome });
    intended.push({ position: intendedPosition, quest: representative, timestamp, outcome: "completed" });
  }

  return {
    actual,
    intended,
    currentPosition: actual.length > 0 ? actual[actual.length - 1].position : 0,
  };
}

// Single source of truth for the "±10% mathematical buffer bank".
import {
  computeGoalPace,
  DAILY_UNIT_CAP,
  MIN_HORIZON_DAYS,
  MAX_HORIZON_DAYS,
  TRAJECTORY_BUFFER_RATIO,
  addDaysToDateKey,
  diffCalendarDays,
  formatDateKey,
  normalizeTimezone,
  questsToCompletionEvents,
  resolveGoalDates,
  toLocalDateKey,
  deriveTrajectoryMilestoneDays,
  type CompletionEvent,
  type GoalPaceEngineInput,
  type GoalPaceResult,
  type PaceStatus,
  type PausePeriod,
} from "@/lib/paceEngine";

export {
  computeGoalPace,
  DAILY_UNIT_CAP,
  MIN_HORIZON_DAYS,
  MAX_HORIZON_DAYS,
  TRAJECTORY_BUFFER_RATIO,
  addDaysToDateKey,
  diffCalendarDays,
  formatDateKey,
  normalizeTimezone,
  questsToCompletionEvents,
  resolveGoalDates,
  toLocalDateKey,
  deriveTrajectoryMilestoneDays,
  type CompletionEvent,
  type GoalPaceEngineInput,
  type GoalPaceResult,
  type PaceStatus,
  type PausePeriod,
};

export function deriveTrajectoryTolerance(trajectory: TrajectoryResult): number {
  const intendedEnd = trajectory.intended.length > 0
    ? trajectory.intended[trajectory.intended.length - 1].position
    : 0;
  return Math.max(1.0, intendedEnd * TRAJECTORY_BUFFER_RATIO);
}

// Founder Decision (Trajectory completeness chunk, Tier 1 #2): shows what
// the actual evidence line is actually made of, by priority. Pure
// aggregation of trajectory.actual — does not change EVIDENCE_STEP or
// currentPosition. Every goal-linked Quest already carries an explicit,
// user-set priority (see types/quest.ts); this reads that field, it does
// not compute or infer one.
export interface PriorityBreakdownEntry {
  priority: QuestPriority;
  completed: number;
  failed: number;
  total: number;
}

export function normalizePriority(priority?: string | null): QuestPriority {
  if (priority === "Essential" || priority === "Core") return "Essential";
  if (priority === "Important") return "Important";
  return "Optional";
}

export function derivePriorityBreakdown(
  items: Array<Quest | TrajectoryPoint>,
  activeGoalName?: string | null,
): PriorityBreakdownEntry[] {
  const order: QuestPriority[] = ["Essential", "Important", "Optional"];
  const safeItems = Array.isArray(items) ? items.filter(Boolean) : [];

  const quests: Quest[] = safeItems.map((item) => {
    if ("quest" in item && item.quest) {
      return item.quest;
    }
    return item as Quest;
  });

  const linkedQuests = quests.filter((q) => isLinkedToActiveGoal(q, activeGoalName));

  return order
    .map((priority) => {
      const matching = linkedQuests.filter((q) => normalizePriority(q.priority) === priority);
      const completed = matching.filter((q) => q.completed).length;
      const failed = matching.filter((q) => q.failed).length;
      return {
        priority,
        completed,
        failed,
        total: matching.length,
      };
    })
    .filter((entry) => entry.total > 0);
}

// Founder Decision (Trajectory completeness chunk, Tier 1 #1): per-series
// consistency, for recurring goal-linked commitments only. Reads
// Quest.seriesId, which already exists (see types/quest.ts) and was
// previously unused by any trajectory computation. One-shot Quests
// (no seriesId) are not part of any series and are excluded here — they
// already appear individually in trajectory.actual and Journey's
// "Recent evidence" list.
export interface SeriesStat {
  seriesId: string;
  title: string;
  completed: number;
  failed: number;
  total: number;
}

export function deriveSeriesStats(quests: Quest[]): SeriesStat[] {
  const bySeriesId = new Map<string, Quest[]>();
  for (const quest of quests) {
    if (!quest.seriesId || !quest.linkedToGoal || (!quest.completed && !quest.failed)) continue;
    const existing = bySeriesId.get(quest.seriesId) ?? [];
    existing.push(quest);
    bySeriesId.set(quest.seriesId, existing);
  }

  return Array.from(bySeriesId.entries())
    .map(([seriesId, occurrences]) => {
      // Title is denormalized per-occurrence, not stored once per series
      // (see Quest.seriesId's comment — no separate series record
      // exists). Using the most recently resolved occurrence's title
      // avoids showing a stale title if it was ever edited, without
      // inventing a series-title concept that isn't in the data model.
      const mostRecent = [...occurrences].sort(
        (a, b) => deriveResolvedAt(b).localeCompare(deriveResolvedAt(a)),
      )[0];
      return {
        seriesId,
        title: mostRecent.title,
        completed: occurrences.filter((q) => q.completed).length,
        failed: occurrences.filter((q) => q.failed).length,
        total: occurrences.length,
      };
    })
    .sort((a, b) => b.total - a.total);
}

// Founder Decision (Trajectory completeness chunk, decision #7): overall
// follow-through across ALL resolved Quests, not just goal-linked ones.
// Deliberately kept separate from deriveTrajectory/deriveGoalStats, which
// are Goal-linked evidence only — this answers a different question
// ("do I generally follow through?") from Trajectory's ("am I moving
// toward my Goal?"), matching the IA doc's separation of Dashboard-style
// general reliability from Journey-style goal progress. Never merged
// into the trajectory position calculation.
export interface FollowThroughStats {
  completed: number;
  failed: number;
  total: number;
}

export function deriveFollowThroughStats(quests: Quest[]): FollowThroughStats {
  const resolved = quests.filter((q) => q.completed || q.failed);
  return {
    completed: resolved.filter((q) => q.completed).length,
    failed: resolved.filter((q) => q.failed).length,
    total: resolved.length,
  };
}

export function deriveFollowThroughRate(quests: Quest[]): number | null {
  const stats = deriveFollowThroughStats(quests);
  return stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : null;
}

export interface JourneyPaceDetails {
  status: PaceStatus;
  label: string;
  badgeLabel: string;
  explanation: string;
  badgeVariant: "neutral" | "success" | "warning" | "destructive";
}

export function deriveJourneyPaceDetails(pace: GoalPaceResult | null): JourneyPaceDetails {
  if (!pace || pace.paceStatus === "establishing") {
    return {
      status: "establishing",
      label: "Establishing Baseline",
      badgeLabel: "Establishing",
      explanation: "Day 1 is active. One missed day will not change your plan.",
      badgeVariant: "neutral",
    };
  }

  if (pace.paceStatus === "complete" || pace.remainingGoalQuests === 0) {
    return {
      status: "ahead",
      label: "Goal Achieved",
      badgeLabel: "Goal Completed",
      explanation: `You finished all ${pace.targetCycleQuests} goal units. Well done.`,
      badgeVariant: "success",
    };
  }

  if (pace.paceStatus === "critical" || pace.isHorizonExpired || pace.daysRemaining <= 0) {
    const criticalExplanation =
      pace.bufferDaysRemaining > 0
        ? "Target date has arrived with steps remaining. Adjust your target date in Profile to continue forward."
        : `Target date has arrived and your ${pace.bufferDaysTotal}-day buffer is used up. Adjust your target date in Profile to continue.`;

    return {
      status: "critical",
      label: "Needs Adjustment",
      badgeLabel: "Needs Adjustment",
      explanation: criticalExplanation,
      badgeVariant: "destructive",
    };
  }

  if (pace.paceStatus === "behind") {
    const daysMoved = pace.horizonExtensionDays;
    return {
      status: "behind",
      label: "Buffer Active",
      badgeLabel: "Buffer Active",
      explanation:
        daysMoved > 0
          ? `Your finish moved +${daysMoved} ${daysMoved === 1 ? "day" : "days"}. Complete extra goal units on active days to catch back up.`
          : "Your safety buffer is absorbing missed days. Complete a goal task today to hold your date.",
      badgeVariant: "warning",
    };
  }

  if (pace.paceStatus === "ahead") {
    return {
      status: "ahead",
      label: "Ahead of Pace",
      badgeLabel: "Ahead of Target",
      explanation: "You are ahead of schedule. Keep your steady daily rhythm.",
      badgeVariant: "success",
    };
  }

  return {
    status: "nominal",
    label: "On Track",
    badgeLabel: "On Track",
    explanation: pace.usingBuffer
      ? `${pace.bufferDaysRemaining} of ${pace.bufferDaysTotal} flex days left. Completing today's task holds your date.`
      : "Your buffer is intact: one missed day will not change your plan.",
    badgeVariant: "success",
  };
}

export interface GoalPaceOptions {
  horizonDays?: number;
  timezone?: string;
  startDate?: string | null;
  pausePeriods?: PausePeriod[];
  completionEvents?: CompletionEvent[];
}

/**
 * Resolves the active goal horizon duration (e.g. 30, 60, or 90 days),
 * clamping to the user's tier allowance when Free limits are active.
 */
export function resolveGoalHorizonDays(params?: {
  preferredHorizonDays?: number | null;
  entitlementHorizonDays?: number | null;
  hasProAccess?: boolean;
}): number {
  const raw = params?.preferredHorizonDays;
  const preferred =
    typeof raw === "number" && Number.isFinite(raw) && raw >= 1
      ? Math.min(365, Math.round(raw))
      : 90;
  if (params?.hasProAccess === false && typeof params?.entitlementHorizonDays === "number") {
    return Math.min(preferred, Math.max(1, Math.round(params.entitlementHorizonDays)));
  }
  return preferred;
}

/**
 * Legacy-compatible adapter over the pure computeGoalPace() engine.
 * Converts quests to idempotent daily-capped completion events without reading
 * explicit `failed` markers.
 */
export function deriveGoalPace(
  quests: Quest[],
  targetDateStr: string | null | undefined,
  nowMs?: number,
  activeGoalName?: string | null,
  options?: GoalPaceOptions,
): GoalPaceResult | null {
  const tz = normalizeTimezone(options?.timezone);
  const resolvedNow = typeof nowMs === "number" && Number.isFinite(nowMs) ? nowMs : Date.now();
  const safeQuests = Array.isArray(quests) ? quests.filter(Boolean) : [];
  const trimmedTarget = typeof targetDateStr === "string" ? targetDateStr.trim() : "";

  let todayKey: string;
  try {
    todayKey = toLocalDateKey(resolvedNow, tz);
  } catch {
    return null;
  }

  const events =
    options?.completionEvents !== undefined
      ? options.completionEvents
      : questsToCompletionEvents(safeQuests, tz, activeGoalName);
  const explicitStart = typeof options?.startDate === "string" ? options.startDate.trim() : "";

  let startKey: string;
  if (explicitStart) {
    try {
      startKey = toLocalDateKey(explicitStart, tz);
    } catch {
      return null;
    }
  } else if (trimmedTarget) {
    let targetKey: string;
    try {
      targetKey = toLocalDateKey(trimmedTarget, tz);
    } catch {
      return null;
    }
    if (typeof options?.horizonDays === "number" && Number.isFinite(options.horizonDays)) {
      const clampedH = Math.max(
        MIN_HORIZON_DAYS,
        Math.min(MAX_HORIZON_DAYS, Math.round(options.horizonDays)),
      );
      startKey = addDaysToDateKey(targetKey, -clampedH);
    } else {
      let earliestKey: string | null = null;
      for (const q of safeQuests) {
        if (!isLinkedToActiveGoal(q, activeGoalName)) continue;
        const ts = q.resolvedAt ?? q.createdAt;
        if (!ts) continue;
        try {
          const dk = toLocalDateKey(ts, tz);
          if (!earliestKey || dk < earliestKey) earliestKey = dk;
        } catch {
          // ignore malformed quest dates
        }
      }
      if (earliestKey && earliestKey < todayKey) {
        startKey = earliestKey;
      } else {
        const diffFromToday = diffCalendarDays(todayKey, targetKey);
        startKey =
          diffFromToday >= 1 && diffFromToday <= MAX_HORIZON_DAYS
            ? todayKey
            : addDaysToDateKey(targetKey, -90);
      }
    }
  } else {
    startKey = todayKey;
  }

  return computeGoalPace({
    startDate: startKey,
    targetDate: trimmedTarget || null,
    timezone: tz,
    completionEvents: events,
    pausePeriods: options?.pausePeriods,
    now: resolvedNow,
    horizonDays: options?.horizonDays,
  });
}



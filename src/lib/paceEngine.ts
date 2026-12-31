import type { Quest } from "@/types/quest";

export const DAILY_UNIT_CAP = 1;
export const MIN_HORIZON_DAYS = 1;
export const MAX_HORIZON_DAYS = 365;
export const TRAJECTORY_BUFFER_RATIO = 0.1;

export type PaceStatus =
  | "establishing"
  | "complete"
  | "ahead"
  | "nominal"
  | "behind"
  | "critical";

export interface CompletionEvent {
  questId: string;
  dayKey?: string;
  completedAt?: string | Date;
  units?: number;
  cancelledAt?: string | null;
}

export interface PausePeriod {
  startDate: string;
  endDate: string;
}

export interface GoalPaceEngineInput {
  startDate: string;
  targetDate?: string | null;
  timezone?: string | null;
  completionEvents: CompletionEvent[];
  pausePeriods?: PausePeriod[];
  now: Date | number | string;
  horizonDays?: number | null;
}

export interface GoalPaceResult {
  targetDate: string | null | undefined;
  targetDateFormatted: string;
  daysRemaining: number;
  isHorizonExpired: boolean;
  remainingGoalQuests: number;
  requiredDailyPace: number;
  actualDailyPace: number;
  recentRhythm: number;
  paceRatio: number;
  paceStatus: PaceStatus;
  isOnTrack: boolean;
  usingBuffer: boolean;
  daysObserved: number;
  recentGoalCompleted: number;
  cycleTotalDays: number;
  targetCycleQuests: number;
  completedGoalQuests: number;
  failedGoalQuests: number;
  elapsedDays: number;
  bufferDaysTotal: number;
  bufferDaysRemaining: number;
  horizonExtensionDays: number;
  projectedTotalDays: number;
  isEarlyArrival: boolean;
  projectedFinishDateFormatted: string;
  isVirtualHorizon: boolean;
}

const MS_PER_CALENDAR_DAY = 86_400_000;
const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function normalizeTimezone(timezone?: string | null): string {
  if (!timezone || typeof timezone !== "string") return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return timezone;
  } catch {
    return "UTC";
  }
}

export function isDateKey(value?: string | null): value is string {
  return typeof value === "string" && DATE_KEY_RE.test(value.trim());
}

export function parseDateKeyParts(dateKey: string): { year: number; month: number; day: number } | null {
  const match = DATE_KEY_RE.exec(dateKey.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  return { year, month, day };
}

export function toLocalDateKey(instant: Date | number | string, timezone?: string | null): string {
  if (typeof instant === "string" && DATE_KEY_RE.test(instant.trim())) {
    return instant.trim();
  }
  const dateObj = instant instanceof Date ? instant : new Date(instant);
  if (isNaN(dateObj.getTime())) {
    throw new RangeError("Invalid instant supplied to toLocalDateKey");
  }

  const safeTz = normalizeTimezone(timezone);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(dateObj);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) {
    throw new RangeError(`Invalid dateKey "${dateKey}"`);
  }
  const utc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + deltaDays));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function diffCalendarDays(fromKey: string, toKey: string): number {
  const fromParts = parseDateKeyParts(fromKey);
  const toParts = parseDateKeyParts(toKey);
  if (!fromParts || !toParts) {
    throw new RangeError(`Invalid dateKey pair "${fromKey}" -> "${toKey}"`);
  }
  const fromUtc = Date.UTC(fromParts.year, fromParts.month - 1, fromParts.day);
  const toUtc = Date.UTC(toParts.year, toParts.month - 1, toParts.day);
  return Math.round((toUtc - fromUtc) / MS_PER_CALENDAR_DAY);
}

export function formatDateKey(dateKey: string): string {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return dateKey;
  const noonUtc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0));
  return noonUtc.toLocaleDateString(undefined, {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function clampHorizon(horizon?: number | null): number {
  if (typeof horizon !== "number" || !Number.isFinite(horizon)) return 90;
  return Math.max(MIN_HORIZON_DAYS, Math.min(MAX_HORIZON_DAYS, Math.round(horizon)));
}

function isDatePaused(dayKey: string, pausePeriods: PausePeriod[]): boolean {
  for (const pause of pausePeriods) {
    if (!pause?.startDate || !pause?.endDate) continue;
    if (dayKey >= pause.startDate && dayKey <= pause.endDate) {
      return true;
    }
  }
  return false;
}

/**
 * Resolves and anchors startDate + targetDate once so missing target dates
 * are computed from startDate + horizon (never derived from moving "now").
 * When targetDate exists, H is strictly derived from the dates, never default 90.
 */
export function resolveGoalDates(params: {
  startDate?: string | null;
  targetDate?: string | null;
  horizonDays?: number | null;
  fallbackStartDate: string;
  timezone?: string | null;
}): {
  startKey: string;
  targetKey: string;
  horizonDays: number;
  isVirtualHorizon: boolean;
} {
  const tz = normalizeTimezone(params.timezone);
  const fallbackStartKey = toLocalDateKey(params.fallbackStartDate, tz);
  const startKey = params.startDate?.trim()
    ? toLocalDateKey(params.startDate.trim(), tz)
    : fallbackStartKey;

  const trimmedTarget = typeof params.targetDate === "string" ? params.targetDate.trim() : "";
  if (trimmedTarget) {
    const targetKey = toLocalDateKey(trimmedTarget, tz);
    const derivedH = Math.max(
      MIN_HORIZON_DAYS,
      Math.min(MAX_HORIZON_DAYS, diffCalendarDays(startKey, targetKey)),
    );
    return {
      startKey,
      targetKey,
      horizonDays: derivedH,
      isVirtualHorizon: false,
    };
  }

  const horizonDays = clampHorizon(params.horizonDays);
  const targetKey = addDaysToDateKey(startKey, horizonDays);
  return {
    startKey,
    targetKey,
    horizonDays,
    isVirtualHorizon: true,
  };
}

/**
 * Converts legacy Quest records into idempotent goal completion events.
 */
export function questsToCompletionEvents(
  quests: Quest[],
  timezone: string,
  activeGoalName?: string | null,
): CompletionEvent[] {
  const safeQuests = Array.isArray(quests) ? quests.filter(Boolean) : [];
  const normalizedGoal = activeGoalName?.trim().toLowerCase() ?? "";

  const events: CompletionEvent[] = [];
  for (const q of safeQuests) {
    if (!q.linkedToGoal || !q.completed) continue;
    if (normalizedGoal && q.goalName && q.goalName.trim().toLowerCase() !== normalizedGoal) {
      continue;
    }
    const resolvedIso = q.resolvedAt ?? q.createdAt;
    if (!resolvedIso) continue;
    events.push({
      questId: q.id,
      dayKey: toLocalDateKey(resolvedIso, timezone),
      completedAt: resolvedIso,
      units: 1,
      cancelledAt: null,
    });
  }
  return events;
}

/**
 * Pure pace & buffer engine.
 * Zero internal Date.now() or clock calls — server time `now` must be passed in.
 */
export function computeGoalPace(input: GoalPaceEngineInput): GoalPaceResult | null {
  if (input.now === undefined || input.now === null) {
    return null;
  }

  const tz = normalizeTimezone(input.timezone);
  let todayKey: string;
  let startKey: string;
  let targetKey: string;
  let H: number;
  let isVirtualHorizon = false;

  try {
    todayKey = toLocalDateKey(input.now, tz);
    startKey = toLocalDateKey(input.startDate, tz);

    const trimmedTarget = typeof input.targetDate === "string" ? input.targetDate.trim() : "";
    if (trimmedTarget) {
      targetKey = toLocalDateKey(trimmedTarget, tz);
      H = Math.max(MIN_HORIZON_DAYS, Math.min(MAX_HORIZON_DAYS, diffCalendarDays(startKey, targetKey)));
    } else {
      isVirtualHorizon = true;
      H = clampHorizon(input.horizonDays);
      targetKey = addDaysToDateKey(startKey, H);
    }
  } catch {
    return null;
  }

  const B = Math.max(1, Math.round(TRAJECTORY_BUFFER_RATIO * H));
  const pausePeriods = Array.isArray(input.pausePeriods) ? input.pausePeriods : [];

  // 1. expectedClosed: finished calendar days strictly before today, excluding paused days, capped at H.
  let expectedClosed = 0;
  const finishedSpanDays = diffCalendarDays(startKey, todayKey);
  if (finishedSpanDays > 0) {
    for (let i = 0; i < finishedSpanDays && expectedClosed < H; i++) {
      const dayKey = addDaysToDateKey(startKey, i);
      if (!isDatePaused(dayKey, pausePeriods)) {
        expectedClosed += 1;
      }
    }
  }

  // 2. Deduplicate completion events by (questId, dayKey), ignore cancelled rows,
  // and collapse goal-linked completions to at most 1 completed day-step per calendar day
  // so multi-routine setups never inflate goal progress or mask missed days.
  const seenKeys = new Set<string>();
  const completedDayKeys = new Set<string>();
  const rawEvents = Array.isArray(input.completionEvents) ? input.completionEvents : [];

  for (const event of rawEvents) {
    if (!event || !event.questId) continue;
    if (event.cancelledAt !== undefined && event.cancelledAt !== null && event.cancelledAt !== "") {
      continue;
    }
    if (typeof event.units === "number" && event.units <= 0) {
      continue;
    }

    let eventDayKey: string;
    try {
      if (event.dayKey && isDateKey(event.dayKey)) {
        eventDayKey = event.dayKey.trim();
      } else if (event.completedAt !== undefined && event.completedAt !== null) {
        eventDayKey = toLocalDateKey(event.completedAt, tz);
      } else {
        continue;
      }
    } catch {
      continue;
    }

    if (eventDayKey < startKey) continue;

    const dedupeKey = `${event.questId}::${eventDayKey}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    completedDayKeys.add(eventDayKey);
  }

  let closedDaysCompleted = 0;
  let todayCompleted = 0;
  let recentGoalCompleted = 0;
  const recentWindowStart = addDaysToDateKey(todayKey, -6);

  for (const dayKey of completedDayKeys) {
    if (dayKey < todayKey) {
      if (!isDatePaused(dayKey, pausePeriods)) {
        closedDaysCompleted += 1;
      }
    } else if (dayKey === todayKey) {
      todayCompleted = 1;
    }
    if (dayKey >= recentWindowStart && dayKey <= todayKey) {
      recentGoalCompleted += 1;
    }
  }

  const done = closedDaysCompleted + todayCompleted;

  // 3. Calendar-day buffer accounting: every unpaused past day with 0 completions
  // drains 1 extra day from the buffer bank cleanly (completing today's regular
  // step never erases yesterday's miss).
  const deficit = Math.max(0, expectedClosed - closedDaysCompleted);
  const surplus = Math.max(0, done - (expectedClosed + 1));
  const bufferUsed = Math.min(deficit, B);
  const bufferDaysRemaining = B - bufferUsed;
  const overflow = Math.max(0, deficit - B);
  const usingBuffer = deficit > 0;

  // 4. Extended target & elapsed days (elapsed counts from startDate, never extendedTarget)
  const extendedTargetKey = addDaysToDateKey(targetKey, overflow);
  const elapsedDays = Math.max(1, diffCalendarDays(startKey, todayKey) + 1);
  const daysRemaining = Math.max(0, diffCalendarDays(todayKey, extendedTargetKey));
  const horizonPassed = diffCalendarDays(todayKey, targetKey) <= 0;
  const remainingGoalQuests = Math.max(0, H - done);

  const requiredDailyPace =
    remainingGoalQuests === 0
      ? 0
      : daysRemaining > 0
        ? Number(Math.min(DAILY_UNIT_CAP, remainingGoalQuests / daysRemaining).toFixed(2))
        : remainingGoalQuests;

  const recentRhythm = Number((recentGoalCompleted / 7).toFixed(2));
  const actualDailyPace = Number((done / Math.max(1, elapsedDays)).toFixed(2));
  const paceRatio = Number((done / Math.max(1, expectedClosed)).toFixed(2));

  // 5. Status (never derived from 7-day trailing rate)
  const paceStatus: PaceStatus = (() => {
    if (expectedClosed === 0) return "establishing";
    if (done >= H) return "complete";
    if (horizonPassed && done < H) return "critical";
    if (overflow > 0) return "behind";
    if (surplus >= 1) return "ahead";
    return "nominal";
  })();

  const isOnTrack = done >= H || (overflow === 0 && !horizonPassed);

  // 6. Projected finish: date last remaining step lands at 1 step/day starting today
  const rawProjectedKey =
    remainingGoalQuests === 0 ? todayKey : addDaysToDateKey(todayKey, remainingGoalQuests);
  const isEarlyArrival =
    deficit === 0 && diffCalendarDays(rawProjectedKey, targetKey) > 1;

  const displayedFinishKey =
    remainingGoalQuests === 0
      ? todayKey
      : overflow > 0
        ? extendedTargetKey
        : isEarlyArrival
          ? rawProjectedKey
          : targetKey;

  const cycleTotalDays = H + overflow;
  const projectedTotalDays = H + deficit;

  return {
    targetDate: trimmedOrFallback(input.targetDate, targetKey),
    targetDateFormatted: formatDateKey(extendedTargetKey),
    daysRemaining,
    isHorizonExpired: horizonPassed,
    remainingGoalQuests,
    requiredDailyPace,
    actualDailyPace,
    recentRhythm,
    paceRatio,
    paceStatus,
    isOnTrack,
    usingBuffer,
    daysObserved: 7,
    recentGoalCompleted,
    cycleTotalDays,
    targetCycleQuests: H,
    completedGoalQuests: done,
    failedGoalQuests: deficit,
    elapsedDays,
    bufferDaysTotal: B,
    bufferDaysRemaining,
    horizonExtensionDays: overflow,
    projectedTotalDays,
    isEarlyArrival,
    projectedFinishDateFormatted: formatDateKey(displayedFinishKey),
    isVirtualHorizon,
  };
}

function trimmedOrFallback(inputTarget: string | null | undefined, resolvedKey: string): string {
  const trimmed = typeof inputTarget === "string" ? inputTarget.trim() : "";
  return trimmed || resolvedKey;
}

/**
 * Computes evenly spaced interior milestone day markers for the TrajectoryVisualizer x-axis
 * so short cycles (e.g. 14d or 30d) never print marks beyond D{cycleTotalDays}.
 */
export function deriveTrajectoryMilestoneDays(cycleTotalDays: number): number[] {
  const total = Math.max(1, Math.round(cycleTotalDays));
  if (total <= 6) return [];
  if (total <= 14) return [Math.round(total / 2)];
  if (total <= 35) return [10, 20].filter((d) => d < total - 3);
  if (total <= 65) return [15, 30, 45].filter((d) => d < total - 4);
  const step = total > 180 ? 30 : 15;
  const days: number[] = [];
  for (let d = step; d < total - 5; d += step) {
    days.push(d);
  }
  return days;
}


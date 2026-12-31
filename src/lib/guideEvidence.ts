import { type Quest, getQuestRole } from "@/types/quest";
import type { CompletionRow } from "@/lib/localVault";
import { toServerLocalDate } from "@/lib/serverTime";
import { deriveGoalCompletionEvents } from "@/lib/completionsSync";
import { classifyGoalDomain, type GoalDomain } from "@/lib/goalDomain";
import {
  addDaysToDateKey,
  diffCalendarDays,
  isDateKey,
  normalizeTimezone,
  toLocalDateKey,
  type CompletionEvent,
  type PausePeriod,
} from "@/lib/paceEngine";
import {
  deriveGoalPace,
  isLinkedToActiveGoal,
  type GoalPaceResult,
} from "@/lib/trajectory";

export type ConfidenceTier = "early" | "emerging" | "solid";
export type EvidenceTier = "early_clue" | "clear_pattern";

export type InsightActionKind =
  | "rebalance"
  | "pause-series"
  | "focus-first"
  | "shrink-task"
  | "link-goal"
  | "view-pace"
  | "open-tasks"
  | "review-goal"
  | "mark-break";

export interface DateRange {
  startDate: string;
  endDate: string;
}

export interface GuideContextOptions {
  primaryGoal?: string | null;
  startDate?: string | null;
  targetDate?: string | null;
  timeWindow?: string | null;
  horizonDays?: number;
  timezone?: string;
  todayStr?: string | null;
  nowMs?: number;
  completions?: CompletionRow[];
  pausePeriods?: PausePeriod[] | null;
  ignoredRanges?: DateRange[] | null;
  dismissedIds?: Set<string> | string[];
  dismissedFingerprints?: Set<string> | string[];
}

export type OccurrenceOutcome =
  | "completed"
  | "missed"
  | "active_today"
  | "future"
  | "paused_skip";

export interface EvidenceOccurrence {
  quest: Quest;
  id: string;
  title: string;
  role: "focus" | "routine";
  seriesId?: string;
  linkedToGoal: boolean;
  priority: Quest["priority"];
  createdDay: string;
  activeDay: string;
  activeWeekday: number;
  wasDeferred: boolean;
  outcome: OccurrenceOutcome;
  evidenceDay: string;
  evidenceWeekday: number;
  evidenceInstant: string;
  completedAtMs: number | null;
  completedLocalHour: number | null;
  completedLocalMinute: number | null;
  isClusteredTimestamp: boolean;
  isUnspawned?: boolean;
}

export interface SeriesLatestInfo {
  seriesId: string;
  quest: Quest;
  title: string;
  role: "focus" | "routine";
  recurrenceDays: number[];
  isPaused: boolean;
  linkedToGoal: boolean;
}

export interface DailyEvidence {
  dateStr: string;
  weekday: number;
  isPaused: boolean;
  isClosed: boolean;
  isScheduledDay: boolean;
  totalCompletions: number;
  goalCompletions: number;
  nonGoalCompletions: number;
  unknownGoalCompletions: number;
  focusDone: number;
  focusMissed: number;
  routineDone: number;
  routineMissed: number;
  completedSeriesIds: Set<string>;
  missedSeriesIds: Set<string>;
  scheduledSeriesIds: Set<string>;
  hasClusteredTimestamps: boolean;
  earliestRoutineMs: number | null;
  earliestFocusMs: number | null;
  latestCompletionLogicalHour: number | null;
  /** True when >=2 routines completed on this day while Focus stayed open/missed */
  routinesWithoutFocus: boolean;
}

export interface GuideEvidenceBundle {
  timezone: string;
  todayStr: string;
  nowMs: number | null;
  startKey: string | null;
  goalDomain: GoalDomain;
  allPauses: PausePeriod[];
  occurrences: EvidenceOccurrence[];
  resolvedOccurrences: EvidenceOccurrence[];
  activeTodayOccurrences: EvidenceOccurrence[];
  futureOccurrences: EvidenceOccurrence[];
  seriesLatest: Map<string, SeriesLatestInfo>;
  dailyMap: Map<string, DailyEvidence>;
  closedUnpausedDays: DailyEvidence[];
  allClosedDays: DailyEvidence[];
  cancelledEventsCount: number;
  clusteredDayShare: number;
  isMostlyBatched: boolean;
  pace: GoalPaceResult | null;
  elapsedDays: number;
  lastCompletionDay: string | null;
  scheduledDaysCount: number;
  scheduledBlankDaysCount: number;
}

export interface GuideSummary {
  completed: number;
  missed: number;
  total: number;
  rate: number | null;
  activeDaysCount: number;
  closedUnpausedDaysCount: number;
  scheduledDaysCount: number;
  scheduledBlankDaysCount: number;
  isMostlyBatched: boolean;
}

const CLUSTER_GAP_MS = 120_000;
const MAX_CALENDAR_SPAN_DAYS = 365;

export function confidenceFromCount(
  sampleSize: number,
  spanDays = sampleSize,
): ConfidenceTier {
  if (sampleSize >= 14 && spanDays >= 12) return "solid";
  if (sampleSize >= 7) return "emerging";
  return "early";
}

export function evidenceTierFromCount(
  sampleSize: number,
  spanDays = sampleSize,
): EvidenceTier {
  return confidenceFromCount(sampleSize, spanDays) === "early"
    ? "early_clue"
    : "clear_pattern";
}

export function evidenceTierFromConfidence(tier: ConfidenceTier): EvidenceTier {
  return tier === "early" ? "early_clue" : "clear_pattern";
}

export function evidenceTierLabel(tier: EvidenceTier): string {
  return tier === "clear_pattern" ? "Clear pattern" : "Early clue";
}

export function confidenceLabel(tier: ConfidenceTier): string {
  switch (tier) {
    case "solid":
      return "Clear pattern";
    case "emerging":
      return "Emerging pattern";
    case "early":
    default:
      return "Early clue";
  }
}

function safeDayKey(isoOrDate: string | undefined | null, timezone: string): string | null {
  if (!isoOrDate || typeof isoOrDate !== "string") return null;
  const trimmed = isoOrDate.trim();
  if (!trimmed) return null;
  if (isDateKey(trimmed)) return trimmed;
  try {
    return toLocalDateKey(trimmed, timezone);
  } catch {
    return null;
  }
}

function safeWeekday(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return 0;
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function getLocalHourMinute(
  instantIso: string,
  timezone: string,
): { hour: number; minute: number; ms: number } | null {
  const dt = new Date(instantIso);
  const ms = dt.getTime();
  if (!Number.isFinite(ms)) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
    }).formatToParts(dt);
    const rawHour = Number(parts.find((p) => p.type === "hour")?.value ?? NaN);
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? NaN);
    if (!Number.isFinite(rawHour) || !Number.isFinite(minute)) return null;
    return { hour: rawHour === 24 ? 0 : rawHour, minute, ms };
  } catch {
    return { hour: dt.getUTCHours(), minute: dt.getUTCMinutes(), ms };
  }
}

function isDatePaused(dayKey: string, pauses: PausePeriod[]): boolean {
  for (const p of pauses) {
    if (!p?.startDate || !p?.endDate) continue;
    if (dayKey >= p.startDate && dayKey <= p.endDate) return true;
  }
  return false;
}

function localNoonMs(dateKey: string, timezone: string): number | null {
  const baseMs = Date.parse(`${dateKey}T12:00:00Z`);
  if (!Number.isFinite(baseMs)) return null;
  try {
    const localDay = toLocalDateKey(baseMs, timezone);
    if (localDay === dateKey) return baseMs;
    const shifted = localDay > dateKey ? baseMs - 12 * 3_600_000 : baseMs + 12 * 3_600_000;
    return Number.isFinite(shifted) ? shifted : baseMs;
  } catch {
    return baseMs;
  }
}

function resolveEffectiveTodayStr(
  quests: Quest[],
  completions: CompletionRow[],
  timezone: string,
  options?: GuideContextOptions,
): { todayStr: string | null; nowMs: number | null } {
  if (options?.todayStr && isDateKey(options.todayStr)) {
    const explicitToday = options.todayStr.trim();
    const resolvedNowMs =
      typeof options.nowMs === "number" && Number.isFinite(options.nowMs)
        ? options.nowMs
        : localNoonMs(explicitToday, timezone);
    return { todayStr: explicitToday, nowMs: resolvedNowMs };
  }
  if (typeof options?.nowMs === "number" && Number.isFinite(options.nowMs)) {
    return {
      todayStr: toLocalDateKey(options.nowMs, timezone),
      nowMs: options.nowMs,
    };
  }

  let maxDate: string | null = null;
  const bump = (dk: string | null) => {
    if (!dk) return;
    if (!maxDate || dk > maxDate) maxDate = dk;
  };

  for (const q of quests) {
    bump(safeDayKey(q.createdAt, timezone));
    bump(safeDayKey(q.resolvedAt, timezone));
  }
  for (const c of completions) {
    if (!c) continue;
    bump(safeDayKey(c.day_key, timezone));
    bump(safeDayKey(c.completed_at, timezone));
  }

  if (!maxDate) {
    return { todayStr: null, nowMs: null };
  }

  return {
    todayStr: maxDate,
    nowMs: localNoonMs(maxDate, timezone),
  };
}

export function reconstructGuideEvidence(
  quests: Quest[],
  timezone?: string,
  options?: GuideContextOptions,
): GuideEvidenceBundle {
  const safeQuests = Array.isArray(quests) ? quests.filter(Boolean) : [];
  const safeCompletions = Array.isArray(options?.completions)
    ? options.completions.filter(Boolean)
    : [];
  const safeTz = normalizeTimezone(options?.timezone ?? timezone);

  const allPauses: PausePeriod[] = [
    ...(Array.isArray(options?.pausePeriods) ? options.pausePeriods : []),
    ...(Array.isArray(options?.ignoredRanges) ? options.ignoredRanges : []),
  ].filter((p) => Boolean(p?.startDate && p?.endDate));

  const { todayStr: resolvedToday, nowMs: resolvedNowMs } = resolveEffectiveTodayStr(
    safeQuests,
    safeCompletions,
    safeTz,
    options,
  );
  const effectiveToday = resolvedToday ?? "1970-01-01";

  // Active completions indexed by quest_id (latest non-cancelled) + cancelled count
  const activeCompletionByQuestId = new Map<string, CompletionRow>();
  const activeKeys = new Set<string>();
  const cancelledOnlyKeys = new Set<string>();

  for (const c of safeCompletions) {
    if (!c?.quest_id) continue;
    const dk = safeDayKey(c.day_key, safeTz) ?? safeDayKey(c.completed_at, safeTz) ?? "";
    const pairKey = `${c.quest_id}::${dk}`;
    if (c.cancelled_at) {
      if (!activeKeys.has(pairKey)) cancelledOnlyKeys.add(pairKey);
      continue;
    }
    activeKeys.add(pairKey);
    cancelledOnlyKeys.delete(pairKey);
    const prev = activeCompletionByQuestId.get(c.quest_id);
    if (!prev || (c.completed_at && (!prev.completed_at || c.completed_at >= prev.completed_at))) {
      activeCompletionByQuestId.set(c.quest_id, c);
    }
  }

  // Group series definitions using latest chronological occurrence
  const seriesOccurrences = new Map<string, Quest[]>();
  for (const q of safeQuests) {
    if (!q.seriesId) continue;
    const list = seriesOccurrences.get(q.seriesId) ?? [];
    list.push(q);
    seriesOccurrences.set(q.seriesId, list);
  }

  const seriesLatest = new Map<string, SeriesLatestInfo>();
  for (const [seriesId, list] of seriesOccurrences) {
    const sorted = [...list].sort((a, b) => {
      const cmp = (b.createdAt || "").localeCompare(a.createdAt || "");
      return cmp !== 0 ? cmp : b.id.localeCompare(a.id);
    });
    const latest = sorted[0];
    const role: "focus" | "routine" = list.some((q) => q.role === "focus")
      ? "focus"
      : getQuestRole(latest);
    const recurrenceDays = Array.isArray(latest.recurrenceDays) ? [...latest.recurrenceDays] : [];
    seriesLatest.set(seriesId, {
      seriesId,
      quest: latest,
      title: latest.title,
      role,
      recurrenceDays,
      isPaused: recurrenceDays.length === 0,
      linkedToGoal: list.some((q) => Boolean(q.linkedToGoal)),
    });
  }

  // Detect clustered timestamps (>=2 completions on the same day within 120 seconds)
  const rawCompletionTimesByDay = new Map<string, number[]>();
  const addCompletionTime = (dayKey: string | null, iso: string | undefined) => {
    if (!dayKey || !iso) return;
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return;
    const arr = rawCompletionTimesByDay.get(dayKey) ?? [];
    arr.push(ms);
    rawCompletionTimesByDay.set(dayKey, arr);
  };

  for (const c of safeCompletions) {
    if (!c || c.cancelled_at) continue;
    const dk = safeDayKey(c.day_key, safeTz) ?? safeDayKey(c.completed_at, safeTz);
    addCompletionTime(dk, c.completed_at);
  }
  for (const q of safeQuests) {
    if (!q.completed || activeCompletionByQuestId.has(q.id)) continue;
    const iso = q.resolvedAt ?? q.createdAt;
    addCompletionTime(safeDayKey(iso, safeTz), iso);
  }

  const clusteredDays = new Set<string>();
  for (const [dk, times] of rawCompletionTimesByDay) {
    if (times.length < 2) continue;
    const sorted = [...times].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] - sorted[i - 1] <= CLUSTER_GAP_MS) {
        clusteredDays.add(dk);
        break;
      }
    }
  }

  // Normalize every quest into an EvidenceOccurrence
  const occurrences: EvidenceOccurrence[] = [];
  for (const q of safeQuests) {
    const compRow = activeCompletionByQuestId.get(q.id);
    const isCompleted = Boolean(q.completed || compRow);
    const createdDay = safeDayKey(q.createdAt, safeTz) ?? effectiveToday;
    const scheduledDay =
      q.scheduledFor && isDateKey(q.scheduledFor) ? q.scheduledFor.trim() : null;
    const activeDay = scheduledDay ?? createdDay;
    const wasDeferred = Boolean(scheduledDay && scheduledDay > createdDay);
    const role = getQuestRole(q);
    const linkedToGoal = isLinkedToActiveGoal(q, options?.primaryGoal);

    let outcome: OccurrenceOutcome;
    let evidenceInstant: string;
    let evidenceDay: string;

    if (isCompleted) {
      outcome = "completed";
      evidenceInstant = compRow?.completed_at || q.resolvedAt || q.createdAt;
      evidenceDay =
        (compRow?.day_key && isDateKey(compRow.day_key)
          ? compRow.day_key
          : safeDayKey(evidenceInstant, safeTz)) ?? activeDay;
    } else if (q.failed) {
      outcome = "missed";
      evidenceDay = q.resolvedAt
        ? (safeDayKey(q.resolvedAt, safeTz) ?? activeDay)
        : activeDay;
      evidenceInstant =
        q.resolvedAt || (evidenceDay !== createdDay ? `${evidenceDay}T23:59:59.000Z` : q.createdAt);
    } else if (!resolvedToday || activeDay === effectiveToday) {
      outcome = "active_today";
      evidenceInstant = q.createdAt;
      evidenceDay = activeDay;
    } else if (activeDay > effectiveToday) {
      outcome = "future";
      evidenceInstant = q.createdAt;
      evidenceDay = activeDay;
    } else if (isDatePaused(activeDay, allPauses)) {
      outcome = "paused_skip";
      evidenceInstant = q.createdAt;
      evidenceDay = activeDay;
    } else {
      outcome = "missed";
      evidenceDay = activeDay;
      evidenceInstant =
        activeDay !== createdDay ? `${activeDay}T23:59:59.000Z` : q.createdAt;
    }

    const hm =
      outcome === "completed" ? getLocalHourMinute(evidenceInstant, safeTz) : null;

    occurrences.push({
      quest: q,
      id: q.id,
      title: q.title,
      role,
      seriesId: q.seriesId,
      linkedToGoal,
      priority: q.priority,
      createdDay,
      activeDay,
      activeWeekday: safeWeekday(activeDay),
      wasDeferred,
      outcome,
      evidenceDay,
      evidenceWeekday: safeWeekday(evidenceDay),
      evidenceInstant,
      completedAtMs: hm?.ms ?? null,
      completedLocalHour: hm?.hour ?? null,
      completedLocalMinute: hm?.minute ?? null,
      isClusteredTimestamp: clusteredDays.has(evidenceDay),
    });
  }

  // Determine earliest real evidence day so blank days before any actual task/completion
  // are never fabricated into closedUnpausedDays or cold-start denominators.
  const explicitStartKey = safeDayKey(options?.startDate, safeTz);

  let earliestEvidenceDay: string | null = null;
  for (const occ of occurrences) {
    const candidate = occ.outcome === "completed" ? occ.evidenceDay : occ.activeDay;
    if (resolvedToday && candidate > effectiveToday) continue;
    if (!earliestEvidenceDay || candidate < earliestEvidenceDay) {
      earliestEvidenceDay = candidate;
    }
  }
  for (const c of safeCompletions) {
    if (!c || c.cancelled_at) continue;
    const dk = safeDayKey(c.day_key, safeTz) ?? safeDayKey(c.completed_at, safeTz);
    if (!dk || (resolvedToday && dk > effectiveToday)) continue;
    if (!earliestEvidenceDay || dk < earliestEvidenceDay) {
      earliestEvidenceDay = dk;
    }
  }

  const startKey = earliestEvidenceDay ?? explicitStartKey;

  const boundedStart =
    earliestEvidenceDay && resolvedToday && earliestEvidenceDay <= effectiveToday
      ? diffCalendarDays(earliestEvidenceDay, effectiveToday) > MAX_CALENDAR_SPAN_DAYS
        ? addDaysToDateKey(effectiveToday, -MAX_CALENDAR_SPAN_DAYS)
        : earliestEvidenceDay
      : null;

  // Synthesize missed occurrences for active recurring series on unopened closed calendar days
  // (days where the app wasn't opened to spawn occurrences, outside paused stretches and deferrals).
  const seriesScheduleForDay = new Map<string, (dk: string) => number[]>();
  const seriesEarliestDay = new Map<string, string>();
  const realOccsBySeries = new Map<string, EvidenceOccurrence[]>();
  const daysWithAnyCreatedQuest = new Set<string>();
  const usedSlotsByDay = new Map<string, { focus: number; routine: number }>();

  for (const occ of occurrences) {
    daysWithAnyCreatedQuest.add(occ.createdDay);
    if (occ.outcome !== "future" && occ.outcome !== "paused_skip") {
      const slotDay = occ.outcome === "completed" ? occ.evidenceDay : occ.activeDay;
      const slots = usedSlotsByDay.get(slotDay) ?? { focus: 0, routine: 0 };
      if (occ.role === "focus") slots.focus += 1;
      else slots.routine += 1;
      usedSlotsByDay.set(slotDay, slots);
    }
    if (!occ.seriesId) continue;
    const list = realOccsBySeries.get(occ.seriesId) ?? [];
    list.push(occ);
    realOccsBySeries.set(occ.seriesId, list);
    const d = occ.activeDay < occ.createdDay ? occ.activeDay : occ.createdDay;
    const prev = seriesEarliestDay.get(occ.seriesId);
    if (!prev || d < prev) seriesEarliestDay.set(occ.seriesId, d);
  }

  const activeRecurringSeries = Array.from(seriesLatest.values())
    .filter((s) => !s.isPaused && s.recurrenceDays.length > 0)
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === "focus" ? -1 : 1;
      return (b.quest.createdAt || "").localeCompare(a.quest.createdAt || "");
    });

  for (const s of activeRecurringSeries) {
    const sOccs = [...(realOccsBySeries.get(s.seriesId) ?? [])].sort((a, b) => {
      const cmp = a.createdDay.localeCompare(b.createdDay);
      return cmp !== 0 ? cmp : (a.quest.createdAt || "").localeCompare(b.quest.createdAt || "");
    });
    seriesScheduleForDay.set(s.seriesId, (dk: string) => {
      let activeSched: number[] | null = null;
      for (const occ of sOccs) {
        if (occ.createdDay <= dk || occ.activeDay <= dk) {
          if (Array.isArray(occ.quest.recurrenceDays) && occ.quest.recurrenceDays.length > 0) {
            activeSched = occ.quest.recurrenceDays;
          }
        } else {
          break;
        }
      }
      return activeSched ?? s.recurrenceDays;
    });
  }

  if (resolvedToday && boundedStart && boundedStart < effectiveToday) {
    const yesterdayStr = addDaysToDateKey(effectiveToday, -1);
    for (const s of activeRecurringSeries) {
      const sStart = seriesEarliestDay.get(s.seriesId);
      if (!sStart) continue;
      const effectiveStart = sStart > boundedStart ? sStart : boundedStart;
      if (effectiveStart > yesterdayStr) continue;

      const sOccs = realOccsBySeries.get(s.seriesId) ?? [];
      const coveredDays = new Set<string>();
      for (const occ of sOccs) {
        coveredDays.add(occ.activeDay);
        coveredDays.add(occ.evidenceDay);
        if (occ.wasDeferred && occ.createdDay < occ.activeDay) {
          const defSpan = Math.min(
            MAX_CALENDAR_SPAN_DAYS,
            diffCalendarDays(occ.createdDay, occ.activeDay),
          );
          for (let j = 0; j <= defSpan; j++) {
            coveredDays.add(addDaysToDateKey(occ.createdDay, j));
          }
        }
      }

      const schedLookup = seriesScheduleForDay.get(s.seriesId)!;
      const spanDays = diffCalendarDays(effectiveStart, yesterdayStr);
      for (let i = 0; i <= spanDays; i++) {
        const dk = addDaysToDateKey(effectiveStart, i);
        if (coveredDays.has(dk)) continue;
        if (isDatePaused(dk, allPauses)) continue;
        if (daysWithAnyCreatedQuest.has(dk)) continue;
        const sched = schedLookup(dk);
        if (!sched.includes(safeWeekday(dk))) continue;

        const daySlots = usedSlotsByDay.get(dk) ?? { focus: 0, routine: 0 };
        if (s.role === "focus" && daySlots.focus >= 1) continue;
        if (s.role === "routine" && daySlots.routine >= 5) continue;
        if (s.role === "focus") daySlots.focus += 1;
        else daySlots.routine += 1;
        usedSlotsByDay.set(dk, daySlots);

        occurrences.push({
          quest: s.quest,
          id: `unspawned:${s.seriesId}:${dk}`,
          title: s.title,
          role: s.role,
          seriesId: s.seriesId,
          linkedToGoal: s.linkedToGoal,
          priority: s.quest.priority,
          createdDay: dk,
          activeDay: dk,
          activeWeekday: safeWeekday(dk),
          wasDeferred: false,
          outcome: "missed",
          evidenceDay: dk,
          evidenceWeekday: safeWeekday(dk),
          evidenceInstant: `${dk}T23:59:59.000Z`,
          completedAtMs: null,
          completedLocalHour: null,
          completedLocalMinute: null,
          isClusteredTimestamp: false,
          isUnspawned: true,
        });
      }
    }
  }

  const dailyMap = new Map<string, DailyEvidence>();
  const ensureDay = (dateStr: string): DailyEvidence => {
    const existing = dailyMap.get(dateStr);
    if (existing) return existing;
    const entry: DailyEvidence = {
      dateStr,
      weekday: safeWeekday(dateStr),
      isPaused: isDatePaused(dateStr, allPauses),
      isClosed: Boolean(resolvedToday && dateStr < effectiveToday),
      isScheduledDay: false,
      totalCompletions: 0,
      goalCompletions: 0,
      nonGoalCompletions: 0,
      unknownGoalCompletions: 0,
      focusDone: 0,
      focusMissed: 0,
      routineDone: 0,
      routineMissed: 0,
      completedSeriesIds: new Set<string>(),
      missedSeriesIds: new Set<string>(),
      scheduledSeriesIds: new Set<string>(),
      hasClusteredTimestamps: clusteredDays.has(dateStr),
      earliestRoutineMs: null,
      earliestFocusMs: null,
      latestCompletionLogicalHour: null,
      routinesWithoutFocus: false,
    };
    dailyMap.set(dateStr, entry);
    return entry;
  };

  if (boundedStart && resolvedToday && earliestEvidenceDay && earliestEvidenceDay <= effectiveToday) {
    const span = diffCalendarDays(boundedStart, effectiveToday);
    for (let i = 0; i <= span; i++) {
      ensureDay(addDaysToDateKey(boundedStart, i));
    }
  }

  const recordCompletionTiming = (
    evidenceInstant: string,
    dk: string,
    localHour: number | null,
    localMinute: number | null,
  ) => {
    if (localHour === null || localMinute === null) return;
    if (localHour < 4) {
      const instantDay = safeDayKey(evidenceInstant, safeTz);
      const val = localHour + 24 + localMinute / 60;
      if (instantDay && instantDay > dk) {
        if (!clusteredDays.has(dk)) {
          const day = ensureDay(dk);
          if (day.latestCompletionLogicalHour === null || val > day.latestCompletionLogicalHour) {
            day.latestCompletionLogicalHour = val;
          }
        }
      } else {
        const priorDayKey = addDaysToDateKey(dk, -1);
        const priorDay = dailyMap.get(priorDayKey);
        if (priorDay && !clusteredDays.has(dk) && !priorDay.hasClusteredTimestamps) {
          if (priorDay.latestCompletionLogicalHour === null || val > priorDay.latestCompletionLogicalHour) {
            priorDay.latestCompletionLogicalHour = val;
          }
        }
      }
      return;
    }

    const day = ensureDay(dk);
    const val = localHour + localMinute / 60;
    if (day.latestCompletionLogicalHour === null || val > day.latestCompletionLogicalHour) {
      day.latestCompletionLogicalHour = val;
    }
  };

  const countedQuestDay = new Set<string>();
  for (const occ of occurrences) {
    if (occ.outcome === "future" || occ.outcome === "paused_skip") continue;
    const dk = occ.outcome === "completed" ? occ.evidenceDay : occ.activeDay;
    const day = ensureDay(dk);
    if (occ.outcome === "completed") {
      countedQuestDay.add(`${occ.id}::${dk}`);
      day.totalCompletions += 1;
      if (occ.linkedToGoal) day.goalCompletions += 1;
      else day.nonGoalCompletions += 1;

      if (occ.role === "focus") {
        day.focusDone += 1;
        if (
          occ.completedAtMs !== null &&
          (day.earliestFocusMs === null || occ.completedAtMs < day.earliestFocusMs)
        ) {
          day.earliestFocusMs = occ.completedAtMs;
        }
      } else {
        day.routineDone += 1;
        if (occ.seriesId) day.completedSeriesIds.add(occ.seriesId);
        if (
          occ.completedAtMs !== null &&
          (day.earliestRoutineMs === null || occ.completedAtMs < day.earliestRoutineMs)
        ) {
          day.earliestRoutineMs = occ.completedAtMs;
        }
      }

      recordCompletionTiming(
        occ.evidenceInstant,
        dk,
        occ.completedLocalHour,
        occ.completedLocalMinute,
      );
    } else if (occ.outcome === "missed") {
      if (occ.role === "focus") day.focusMissed += 1;
      else {
        day.routineMissed += 1;
        if (occ.seriesId) day.missedSeriesIds.add(occ.seriesId);
      }
    }
  }

  // Also include completion rows for deleted quests that have no quest entry
  const questById = new Map<string, Quest>();
  for (const q of safeQuests) questById.set(q.id, q);
  for (const c of safeCompletions) {
    if (!c || c.cancelled_at || !c.quest_id) continue;
    const dk = safeDayKey(c.day_key, safeTz) ?? safeDayKey(c.completed_at, safeTz);
    if (!dk) continue;
    const pairKey = `${c.quest_id}::${dk}`;
    if (countedQuestDay.has(pairKey)) continue;
    countedQuestDay.add(pairKey);
    const q = questById.get(c.quest_id);
    const day = ensureDay(dk);
    day.totalCompletions += 1;
    const hm = c.completed_at ? getLocalHourMinute(c.completed_at, safeTz) : null;
    if (q) {
      if (isLinkedToActiveGoal(q, options?.primaryGoal)) day.goalCompletions += 1;
      else day.nonGoalCompletions += 1;
      if (getQuestRole(q) === "focus") {
        day.focusDone += 1;
        if (hm && (day.earliestFocusMs === null || hm.ms < day.earliestFocusMs)) {
          day.earliestFocusMs = hm.ms;
        }
      } else {
        day.routineDone += 1;
        if (q.seriesId) day.completedSeriesIds.add(q.seriesId);
        if (hm && (day.earliestRoutineMs === null || hm.ms < day.earliestRoutineMs)) {
          day.earliestRoutineMs = hm.ms;
        }
      }
    } else {
      // Deleted quests have unknown goal linkage; never misclassify as non-goal busywork.
      day.unknownGoalCompletions += 1;
    }

    if (c.completed_at && hm) {
      recordCompletionTiming(c.completed_at, dk, hm.hour, hm.minute);
    }
  }

  // Annotate recurring series expectations and whether each day was scheduled vs an intentional off-day.
  for (const day of dailyMap.values()) {
    for (const s of activeRecurringSeries) {
      const sStart = seriesEarliestDay.get(s.seriesId);
      const schedLookup = seriesScheduleForDay.get(s.seriesId);
      const sched = schedLookup ? schedLookup(day.dateStr) : s.recurrenceDays;
      if (sStart && day.dateStr >= sStart && sched.includes(day.weekday)) {
        day.scheduledSeriesIds.add(s.seriesId);
      }
    }
    const hasExplicitOnDay =
      day.totalCompletions > 0 || day.focusMissed > 0 || day.routineMissed > 0;
    if (hasExplicitOnDay || day.scheduledSeriesIds.size > 0) {
      day.isScheduledDay = true;
    } else if (activeRecurringSeries.length > 0) {
      // User follows weekday/subset recurring schedules -> days outside all active recurrenceDays are off-days.
      day.isScheduledDay = false;
    } else {
      day.isScheduledDay = true;
    }
    day.routinesWithoutFocus =
      day.routineDone >= 2 && day.focusDone === 0 && day.focusMissed > 0;
  }

  const allClosedDays = Array.from(dailyMap.values())
    .filter((d) => d.isClosed)
    .sort((a, b) => a.dateStr.localeCompare(b.dateStr));
  const closedUnpausedDays = allClosedDays.filter((d) => !d.isPaused);
  const scheduledDaysCount = closedUnpausedDays.filter((d) => d.isScheduledDay).length;
  const scheduledBlankDaysCount = closedUnpausedDays.filter(
    (d) => d.isScheduledDay && d.totalCompletions === 0,
  ).length;

  const activeDaysWithCompletions = Array.from(dailyMap.values()).filter(
    (d) => d.totalCompletions > 0,
  );
  const clusteredDayCount = activeDaysWithCompletions.filter(
    (d) => d.hasClusteredTimestamps,
  ).length;
  const clusteredDayShare =
    activeDaysWithCompletions.length > 0
      ? clusteredDayCount / activeDaysWithCompletions.length
      : 0;

  // Last completion day across everything
  let lastCompletionDay: string | null = null;
  for (const d of activeDaysWithCompletions) {
    if (!resolvedToday || d.dateStr <= effectiveToday) {
      if (!lastCompletionDay || d.dateStr > lastCompletionDay) {
        lastCompletionDay = d.dateStr;
      }
    }
  }

  // Pace engine integration (respecting pausePeriods + completions when available)
  let pace: GoalPaceResult | null = null;
  if (resolvedNowMs !== null && (options?.targetDate || options?.startDate || safeQuests.length > 0)) {
    const completionEvents: CompletionEvent[] | undefined =
      options?.completions !== undefined
        ? deriveGoalCompletionEvents(safeQuests, safeCompletions, options?.primaryGoal)
        : undefined;
    pace = deriveGoalPace(
      safeQuests,
      options?.targetDate ?? null,
      resolvedNowMs,
      options?.primaryGoal,
      {
        horizonDays: options?.horizonDays,
        timezone: safeTz,
        startDate: options?.startDate,
        pausePeriods: allPauses,
        completionEvents,
      },
    );
  }

  const elapsedDays =
    pace?.elapsedDays ??
    (startKey && resolvedToday
      ? Math.max(1, diffCalendarDays(startKey, effectiveToday) + 1)
      : 1);

  return {
    timezone: safeTz,
    todayStr: effectiveToday,
    nowMs: resolvedNowMs,
    startKey,
    goalDomain: classifyGoalDomain(options?.primaryGoal ?? ""),
    allPauses,
    occurrences,
    resolvedOccurrences: occurrences.filter(
      (o) => o.outcome === "completed" || o.outcome === "missed",
    ),
    activeTodayOccurrences: occurrences.filter((o) => o.outcome === "active_today"),
    futureOccurrences: occurrences.filter((o) => o.outcome === "future"),
    seriesLatest,
    dailyMap,
    closedUnpausedDays,
    allClosedDays,
    cancelledEventsCount: cancelledOnlyKeys.size,
    clusteredDayShare,
    isMostlyBatched: clusteredDayShare >= 0.5 && activeDaysWithCompletions.length >= 2,
    pace,
    elapsedDays,
    lastCompletionDay,
    scheduledDaysCount,
    scheduledBlankDaysCount,
  };
}

export function summarizeGuideBundle(bundle: GuideEvidenceBundle): GuideSummary {
  const completed = bundle.resolvedOccurrences.filter((o) => o.outcome === "completed").length;
  const missed = bundle.resolvedOccurrences.filter((o) => o.outcome === "missed").length;
  const total = completed + missed;
  const activeDaysCount = Array.from(bundle.dailyMap.values()).filter(
    (d) => d.totalCompletions > 0,
  ).length;
  return {
    completed,
    missed,
    total,
    rate: total > 0 ? Math.round((completed / total) * 100) : null,
    activeDaysCount,
    closedUnpausedDaysCount: bundle.closedUnpausedDays.length,
    scheduledDaysCount: bundle.scheduledDaysCount,
    scheduledBlankDaysCount: bundle.scheduledBlankDaysCount,
    isMostlyBatched: bundle.isMostlyBatched,
  };
}

export function computeGuideSummary(
  quests: Quest[],
  options?: GuideContextOptions,
): GuideSummary {
  const bundle = reconstructGuideEvidence(quests, options?.timezone, options);
  return summarizeGuideBundle(bundle);
}

export function getMultiDayBlackoutDays(bundle: GuideEvidenceBundle): Set<string> {
  const blackout = new Set<string>();
  const scheduled = bundle.closedUnpausedDays.filter((d) => d.isScheduledDay);
  if (scheduled.length < 3) return blackout;

  const hasPauseBetween = (olderKey: string, newerKey: string): boolean => {
    const span = diffCalendarDays(olderKey, newerKey);
    if (span <= 1) return false;
    for (let i = 1; i < span; i++) {
      if (isDatePaused(addDaysToDateKey(olderKey, i), bundle.allPauses)) {
        return true;
      }
    }
    return false;
  };

  let run: string[] = [];
  for (let i = 0; i < scheduled.length; i++) {
    const curr = scheduled[i];
    const prev = i > 0 ? scheduled[i - 1] : null;
    const contiguous =
      prev !== null &&
      diffCalendarDays(prev.dateStr, curr.dateStr) >= 1 &&
      !hasPauseBetween(prev.dateStr, curr.dateStr);

    if (curr.totalCompletions === 0) {
      if (run.length > 0 && contiguous) {
        run.push(curr.dateStr);
      } else {
        if (run.length >= 3) {
          for (const d of run) blackout.add(d);
        }
        run = [curr.dateStr];
      }
    } else {
      if (run.length >= 3) {
        for (const d of run) blackout.add(d);
      }
      run = [];
    }
  }
  if (run.length >= 3) {
    for (const d of run) blackout.add(d);
  }
  return blackout;
}

export function isDismissedItem(
  id: string,
  fingerprint: string | undefined,
  options?: GuideContextOptions,
): boolean {
  if (options?.dismissedIds) {
    const set =
      options.dismissedIds instanceof Set
        ? options.dismissedIds
        : new Set(options.dismissedIds);
    if (set.has(id)) return true;
  }
  if (fingerprint && options?.dismissedFingerprints) {
    const fpSet =
      options.dismissedFingerprints instanceof Set
        ? options.dismissedFingerprints
        : new Set(options.dismissedFingerprints);
    if (fpSet.has(fingerprint)) return true;
  }
  return false;
}

export { toServerLocalDate };

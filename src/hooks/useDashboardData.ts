import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Quest, QuestRole, getQuestRole } from "@/types/quest";
import { getServerLocalDate, toServerLocalDate } from "@/lib/serverTime";
import { comparePriorityThenCreatedAt } from "@/lib/priority";
import {
  QuestMutationPayload,
  applyOfflineQueueLocally,
  executeOrQueueQuestMutation,
  flushOfflineQuestQueue,
  hydrateOfflineQuestQueueFromVault,
  readOfflineQuestQueue,
} from "@/lib/offlineSyncQueue";
import {
  applyPendingCompletionsLocally,
  buildCompletionEvent,
  cancelScheduledCompletionFlush,
  enqueueCompletionEvent,
  fetchCompletionDeltas,
  flushCompletionQueue,
  hydrateQuestsWithCompletions,
  mergeCompletionDeltas,
  scheduleDebouncedCompletionFlush,
  stripQuestCompletionFields,
} from "@/lib/completionsSync";
import {
  readCachedCompletions,
  readCachedGameState,
  readPendingCompletionsQueue,
  writeCachedCompletions,
  writeCachedGameState,
  type CompletionRow,
} from "@/lib/localVault";
import { toLocalDateKey } from "@/lib/paceEngine";

// Focus & Cadence Model: allows up to 6 active quests at a time
// strictly partitioned as: 1 Primary Focus + up to 5 Supporting Routines.
export const MAX_ACTIVE_QUESTS = 6;
export const MAX_FOCUS_SLOTS = 1;
export const MAX_ROUTINE_SLOTS = 5;

// Founder Decision (RPG removal / Trajectory finalization chunk):
// DashboardState no longer carries level, currentXp, maxXp, credits,
// totalQuestsCompleted, stats, or a persisted trajectory scalar. All were
// RPG-era or RPG-adjacent: level/XP/credits/stats had zero live
// consumers (confirmed — the one component that read them,
// QuietProgress, was itself dead code, never mounted); the persisted
// `trajectory` scalar duplicated what lib/trajectory.ts's
// deriveTrajectory() already computes correctly from `quests` alone,
// and was flagged as an unresolved dual-representation since the Journey
// chunk. Trajectory is now derived-only — there is exactly one
// implementation of "what is the user's trajectory," not two that could
// silently disagree. The DB columns themselves are left in place (no
// migration) per "prefer existing data structures before introducing
// migrations" — the app simply no longer selects, writes, or trusts them.
export interface DashboardState {
  quests: Quest[];
}

const emptyState: DashboardState = {
  quests: [],
};

// Founder Decision (Quest cadence chunk): recurrence is chosen as one of
// six named presets. Resolution happens here (hook level), not in the UI
// component, specifically so "Weekly" can use the server-authoritative
// weekday (see load()/commitToTodaysQuest below) rather than the
// client's own Date().getDay() — the entire point of the server-time
// system is that no recurrence-relevant date/weekday value is ever
// sourced from the client's clock.
export type CadencePreset = "Once" | "Daily" | "Weekdays" | "ThreePerWeek" | "Weekends" | "Weekly" | "Custom";

function resolveRecurrenceDays(preset: CadencePreset, customDays: number[], todayWeekday: number): number[] | undefined {
  switch (preset) {
    case "Once": return undefined;
    case "Daily": return [0, 1, 2, 3, 4, 5, 6];
    case "Weekdays": return [1, 2, 3, 4, 5];
    case "ThreePerWeek": return [1, 3, 5];
    case "Weekends": return [0, 6];
    case "Weekly": return [todayWeekday];
    case "Custom": return customDays.length > 0 ? customDays : undefined;
  }
}

export function inferCadenceFromDays(
  recurrenceDays?: number[],
  todayWeekday?: number,
): { cadence: CadencePreset; customDays: number[] } {
  if (!recurrenceDays || recurrenceDays.length === 0) {
    return { cadence: "Once", customDays: [] };
  }
  const sorted = Array.from(new Set(recurrenceDays)).sort((a, b) => a - b);
  const key = sorted.join(",");
  if (key === "0,1,2,3,4,5,6") return { cadence: "Daily", customDays: [] };
  if (key === "1,2,3,4,5") return { cadence: "Weekdays", customDays: [] };
  if (key === "1,3,5") return { cadence: "ThreePerWeek", customDays: [] };
  if (key === "0,6") return { cadence: "Weekends", customDays: [] };
  if (sorted.length === 1 && todayWeekday !== undefined && sorted[0] === todayWeekday) {
    return { cadence: "Weekly", customDays: sorted };
  }
  return { cadence: "Custom", customDays: sorted };
}

// A quest expires when it was scoped to "Today" and its creation date is
// not today's date — it simply stops being eligible to act as the active/
// promoted quest. This does not mark it failed, delete it, or otherwise
// touch the stored record: the raw quest (title, createdAt, reward
// fields, everything) is left completely untouched so a later
// Goal/Trajectory chunk can still recover exactly what was missed and
// when, on its own terms. Quests with a timeFrame other than "Today"
// (none currently exist — every quest is created via commitToTodaysQuest
// — but the check is defensive) are never subject to this.
//
// Human label for the next day a recurring series becomes eligible again.
// Pure weekday arithmetic (mod 7), not Date-object manipulation:
// constructing a new Date from a server-local calendar date string and
// calling .getDay()/.setDate() on it would reinterpret that date through
// the CLIENT's own timezone, silently reintroducing exactly the
// client-timezone dependency the server-authoritative system exists to
// remove. Takes the already-correct current weekday as a plain number.
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function nextEligibleDayLabel(recurrenceDays: number[], fromWeekday: number): string {
  for (let offset = 1; offset <= 7; offset++) {
    const candidateWeekday = (fromWeekday + offset) % 7;
    if (recurrenceDays.includes(candidateWeekday)) {
      return offset === 1 ? "tomorrow" : WEEKDAY_NAMES[candidateWeekday];
    }
  }
  return "soon";
}


// Founder Decision (Reliability chunk): root-cause fix. createdAt is a
// UTC instant (e.g. "2026-09-05T19:00:00.000Z"). `today` is always the
// user's server-authoritative LOCAL calendar date (serverLocal.dateStr).
// Comparing createdAt.split("T")[0] (createdAt's UTC calendar date)
// directly against `today` (a local calendar date) is wrong for any
// non-UTC timezone: for a user in IST (UTC+5:30) whose local time is
// September 6, 00:30, the UTC instant is still September 5, 19:00 — so
// the old comparison read the Quest as created "yesterday" and expired
// it immediately, on the same local day it was committed to. `timezone`
// is now REQUIRED (previously defaulted to the client's own UTC day,
// which is exactly the same bug moved one level up — see the removed
// default below in the diff). createdAt is converted through the same
// toServerLocalDate() used everywhere else a UTC instant becomes a local
// calendar date, so there is exactly one time-conversion path in this
// file, not two.
export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return dateStr;
  }
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function resolveScheduledForOnToday(
  questCreatedAt: string,
  todayStr: string,
  timezone: string,
): string | null {
  try {
    const createdDay = toServerLocalDate(new Date(questCreatedAt), timezone).dateStr;
    return createdDay === todayStr ? null : todayStr;
  } catch {
    return null;
  }
}

export function isQuestExpired(quest: Quest, today: string, timezone: string): boolean {
  if (quest.completed || quest.failed) return false;
  if (quest.timeFrame !== "Today") return false;
  if (quest.scheduledFor && quest.scheduledFor > today) return false;
  const activeDay = quest.scheduledFor ?? toServerLocalDate(new Date(quest.createdAt), timezone).dateStr;
  return activeDay !== today;
}

export function isQuestResolvedToday(quest: Quest, today: string, timezone: string): boolean {
  if (!quest.completed && !quest.failed) return false;
  const resolvedAt = quest.resolvedAt || quest.createdAt;
  if (!resolvedAt) return false;
  try {
    return toServerLocalDate(new Date(resolvedAt), timezone).dateStr === today;
  } catch {
    return resolvedAt.startsWith(today);
  }
}

// True if this Quest currently counts toward the account's active-Quest
// capacity: neither resolved (completed/failed), rescheduled into the future,
// nor expired. Shared by the commit-time capacity guard, the recurrence
// continuation check, and `activeQuests` below — same definition, one place.
//
// `today` and `timezone` are both REQUIRED, not defaulted, and must
// always be the caller's server-authoritative values (serverLocal.dateStr
// and the account's stored IANA timezone). See isQuestExpired above for
// the root-cause bug this guards against reintroducing.
export function occupiesActiveSlot(quest: Quest, today: string, timezone: string): boolean {
  if (quest.completed || quest.failed) return false;
  if (quest.scheduledFor && quest.scheduledFor > today) return false;
  return !isQuestExpired(quest, today, timezone);
}

export function countReservedSlots(
  quests: Quest[],
  today: string,
  timezone: string,
  excludeQuestId?: string,
): { focusCount: number; routineCount: number } {
  let focusCount = 0;
  let routineCount = 0;

  for (const q of quests) {
    if (!q || (excludeQuestId && q.id === excludeQuestId)) continue;
    const role = getQuestRole(q);

    if (role === "focus") {
      const isActiveToday = occupiesActiveSlot(q, today, timezone);
      const isCompletedToday = q.completed && isQuestResolvedToday(q, today, timezone);
      if (isActiveToday || isCompletedToday) {
        focusCount += 1;
      }
    } else {
      const isActiveToday = occupiesActiveSlot(q, today, timezone);
      const isScheduledFuture =
        !q.completed && !q.failed && Boolean(q.scheduledFor && q.scheduledFor > today);
      if (isActiveToday || isScheduledFuture) {
        routineCount += 1;
      }
    }
  }

  return { focusCount, routineCount };
}

// Founder Decision (Quest recurrence chunk): a recurring series survives
// every occurrence — completing or missing one does not end the series.
// The next occurrence appears automatically once (a) the series' most
// recent occurrence is resolved, (b) today (server-authoritative) is one
// of the series' recurrenceDays, (c) no occurrence for this series
// already exists today (idempotency — a second load the same day must
// not create a duplicate), and (d) the account has not reached
// MAX_ACTIVE_QUESTS active Quests.
//
// Founder Decision (Quest lifecycle reconciliation chunk):
// MAX_ACTIVE_QUESTS is 6 (1 Primary Focus + up to 5 Supporting Routines).
// Each sweep checks slot limits independently (1 Focus, 5 Routines); when
// more than one series is eligible for available slots, priority (via
// comparePriorityThenCreatedAt on each series' most recent occurrence)
// decides which ones are created.
//
// Founder Decision (this chunk): a series that loses the slot gets NO
// occurrence created for it at all — never a phantom record that would
// later be swept to failed. It simply remains resolved-and-eligible
// (isResolved && isEligibleToday && !alreadyHasToday all still true) and
// is re-evaluated on every subsequent sweep — later the same day if the
// slot frees up, or on its next eligible day otherwise — with no
// historical trace of the day(s) it didn't get the slot. This is the
// explicitly confirmed behavior, not a gap to fix.
//
// todayStr/todayWeekday/nowInstant are all sourced from
// getServerLocalDate() by the caller (load(), below) — this function
// itself has no knowledge of clocks beyond the timezone it's given,
// only calendar-date comparisons, which keeps it trivially testable.
export function nextOccurrencesToCreate(
  quests: Quest[],
  todayStr: string,
  todayWeekday: number,
  nowInstant: Date,
  timezone: string,
): Quest[] {
  const seriesIds = Array.from(
    new Set(quests.filter((q) => q.seriesId).map((q) => q.seriesId as string)),
  );

  const created: Quest[] = [];
  let { focusCount: activeFocusCount, routineCount: activeRoutineCount } = countReservedSlots(
    quests,
    todayStr,
    timezone,
  );

  const mostRecentBySeriesId = new Map<string, Quest>();
  const roleBySeriesId = new Map<string, QuestRole>();
  for (const seriesId of seriesIds) {
    const occurrences = quests.filter((q) => q.seriesId === seriesId);
    const mostRecent = occurrences.reduce((latest, q) => (q.createdAt > latest.createdAt ? q : latest));
    mostRecentBySeriesId.set(seriesId, mostRecent);
    // Preserve 'focus' role across recurrences (and self-heal series whose prior continuation lost it)
    const inheritedRole: QuestRole = occurrences.some((q) => q.role === "focus")
      ? "focus"
      : getQuestRole(mostRecent);
    roleBySeriesId.set(seriesId, inheritedRole);
  }

  // Prioritize Primary Focus series first, then rank by priority and recency
  const orderedSeriesIds = [...seriesIds].sort((a, b) => {
    const roleA = roleBySeriesId.get(a)!;
    const roleB = roleBySeriesId.get(b)!;
    if (roleA !== roleB) return roleA === "focus" ? -1 : 1;
    return comparePriorityThenCreatedAt(mostRecentBySeriesId.get(a)!, mostRecentBySeriesId.get(b)!);
  });

  for (const seriesId of orderedSeriesIds) {
    if (activeFocusCount + activeRoutineCount >= MAX_ACTIVE_QUESTS) break;

    const mostRecent = mostRecentBySeriesId.get(seriesId)!;
    const inheritedRole = roleBySeriesId.get(seriesId)!;
    if (inheritedRole === "focus" && activeFocusCount >= MAX_FOCUS_SLOTS) continue;
    if (inheritedRole === "routine" && activeRoutineCount >= MAX_ROUTINE_SLOTS) continue;

    const occurrences = quests.filter((q) => q.seriesId === seriesId);
    const alreadyHasToday = occurrences.some(
      (q) => toServerLocalDate(new Date(q.createdAt), timezone).dateStr === todayStr,
    );
    const hasPendingFutureOccurrence = occurrences.some(
      (q) => !q.completed && !q.failed && Boolean(q.scheduledFor && q.scheduledFor > todayStr),
    );
    const isClosedOrExpired =
      mostRecent.completed ||
      mostRecent.failed ||
      isQuestExpired(mostRecent, todayStr, timezone);
    const isEligibleToday = (mostRecent.recurrenceDays ?? []).includes(todayWeekday);

    if (isClosedOrExpired && isEligibleToday && !alreadyHasToday && !hasPendingFutureOccurrence) {
      const next: Quest = {
        ...mostRecent,
        id: crypto.randomUUID(),
        completed: false,
        failed: false,
        role: inheritedRole,
        resolvedAt: undefined,
        scheduledFor: undefined,
        createdAt: nowInstant.toISOString(),
      };
      delete next.scheduledFor;
      created.push(next);
      if (inheritedRole === "focus") {
        activeFocusCount += 1;
      } else {
        activeRoutineCount += 1;
      }
    }
  }

  return created;
}

export function useDashboardData(userId?: string, timezone?: string | null) {
  const [state, setState] = useState<DashboardState>(emptyState);
  const [completions, setCompletions] = useState<CompletionRow[]>([]);
  const completionsRef = useRef<CompletionRow[]>([]);
  const rawQuestsRef = useRef<Quest[]>([]);
  // The user's server-authoritative local calendar date, as of the last
  // successful load() — the same value load()'s own sweep already
  // computes via getServerLocalDate(timezone). `activeQuests` (below) is a
  // synchronous value re-derived on every render, so it cannot call the
  // async RPC itself; this is the one place that value is cached for it
  // to reuse, rather than activeQuests falling back to a client-clock
  // default (see occupiesActiveSlot). Null only before the first load
  // resolves, when state.quests is empty anyway.
  const [todayStr, setTodayStr] = useState<string | null>(null);
  const [todayWeekday, setTodayWeekday] = useState<number | null>(null);
  const [serverNowMs, setServerNowMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(Boolean(userId));
  const [saving, setSaving] = useState(false);
  // Synchronous re-entrancy guard for the three write functions below.
  // `saving` (React state) is what the UI reads to disable buttons/show a
  // spinner, but state updates are batched — two rapid clicks can both
  // observe the same stale `saving === false` before the first click's
  // setSaving(true) has flushed. A ref has no such delay, so it's the
  // actual concurrency lock; `saving` remains the only thing consumers
  // ever read.
  const writeLockRef = useRef(false);
  // Distinguishes "load exhausted its retries without finding/reading a
  // row" from "still loading" and "loaded successfully". Without this,
  // a failed load was indistinguishable downstream from a genuinely new
  // account with default stats — the exact disguised-failure pattern
  // fetchProfile in AuthProvider was already fixed to avoid. Consumers
  // must check this before treating `state` as authoritative.
  const [error, setError] = useState(false);

  // Retries briefly (mirroring AuthProvider.fetchProfile) to cover the
  // same short window between a successful signup and the handle_new_user
  // trigger's row becoming visible to PostgREST. On exhaustion, `state` is
  // deliberately left untouched (not reset to emptyState) — if this is a
  // reload after a prior successful load, the last known-good state stays
  // visible rather than being silently replaced with fabricated defaults;
  // `error` is what callers must check, not the shape of `state`.
  const load = useCallback(async (attempts = 3, delayMs = 300) => {
    if (!userId) {
      setState(emptyState);
      setLoading(false);
      setError(false);
      return;
    }

    if (import.meta.env.DEV && userId === 'dev-mock-user') {
      const now = new Date();
      const todayIso = now.toISOString();
      const todayDate = todayIso.split('T')[0];
      const d1 = new Date(Date.now() - 86400000).toISOString();
      const d2 = new Date(Date.now() - 86400000 * 2).toISOString();
      const d3 = new Date(Date.now() - 86400000 * 3).toISOString();
      const d4 = new Date(Date.now() - 86400000 * 4).toISOString();
      const d5 = new Date(Date.now() - 86400000 * 5).toISOString();

      const mockQuests: Quest[] = [
        {
          id: 'dev-1',
          title: 'Do pushups (3 sets of 20)',
          timeFrame: 'Today',
          priority: 'Essential',
          role: 'focus',
          completed: false,
          failed: false,
          createdAt: todayIso,
          linkedToGoal: true,
          goalName: 'Build consistent daily discipline & master systems',
        },
        {
          id: 'dev-2',
          title: 'Read 20 pages of system design',
          timeFrame: 'Today',
          priority: 'Important',
          role: 'routine',
          completed: false,
          failed: false,
          createdAt: todayIso,
        },
        {
          id: 'dev-3',
          title: 'Walk 3,000 steps morning brisk pace',
          timeFrame: 'Today',
          priority: 'Optional',
          role: 'routine',
          completed: true,
          failed: false,
          createdAt: todayIso,
          resolvedAt: todayIso,
        },
        {
          id: 'dev-4',
          title: 'Review system architecture and prune cognitive noise',
          timeFrame: 'Today',
          priority: 'Important',
          completed: true,
          failed: false,
          createdAt: d1,
          resolvedAt: d1,
          linkedToGoal: true,
          goalName: 'Build consistent daily discipline & master systems',
        },
        {
          id: 'dev-5',
          title: 'Complete 5km outdoor cadence run',
          timeFrame: 'Today',
          priority: 'Important',
          role: 'routine',
          completed: true,
          failed: false,
          createdAt: d2,
          resolvedAt: d2,
        },
        {
          id: 'dev-6',
          title: 'Deep focus block — zero context switching',
          timeFrame: 'Today',
          priority: 'Important',
          completed: true,
          failed: false,
          createdAt: d3,
          resolvedAt: d3,
          linkedToGoal: true,
          goalName: 'Build consistent daily discipline & master systems',
        },
        {
          id: 'dev-7',
          title: 'Weekly system calibration & evidence review',
          timeFrame: 'Today',
          priority: 'Important',
          role: 'routine',
          completed: true,
          failed: false,
          createdAt: d4,
          resolvedAt: d4,
        },
        {
          id: 'dev-8',
          title: 'Draft architectural proposal for review',
          timeFrame: 'Today',
          priority: 'Important',
          completed: true,
          failed: false,
          createdAt: d5,
          resolvedAt: d5,
          linkedToGoal: true,
          goalName: 'Build consistent daily discipline & master systems',
        },
        {
          id: 'dev-9',
          title: 'Morning stretch routine',
          timeFrame: 'Today',
          priority: 'Important',
          role: 'routine',
          completed: false,
          failed: true,
          seriesId: 'series-stretch',
          recurrenceDays: [1, 2, 3, 4, 5],
          createdAt: d1,
          resolvedAt: d1,
        },
        {
          id: 'dev-10',
          title: 'Morning stretch routine',
          timeFrame: 'Today',
          priority: 'Important',
          role: 'routine',
          completed: false,
          failed: true,
          seriesId: 'series-stretch',
          recurrenceDays: [1, 2, 3, 4, 5],
          createdAt: d2,
          resolvedAt: d2,
        },
        {
          id: 'dev-11',
          title: 'Morning stretch routine',
          timeFrame: 'Today',
          priority: 'Important',
          role: 'routine',
          completed: false,
          failed: true,
          seriesId: 'series-stretch',
          recurrenceDays: [1, 2, 3, 4, 5],
          createdAt: d3,
          resolvedAt: d3,
        },
        {
          id: 'dev-12',
          title: 'One-off quick errand',
          timeFrame: 'Today',
          priority: 'Important',
          role: 'routine',
          completed: false,
          failed: true,
          createdAt: d4,
          resolvedAt: d4,
        },
      ];

      const mockCompletions: CompletionRow[] = mockQuests
        .filter((q) => q.completed)
        .map((q) => ({
          id: `mock-${q.id}`,
          quest_id: q.id,
          day_key: toLocalDateKey(q.resolvedAt ?? q.createdAt, timezone || "UTC"),
          units: 1,
          client_event_id: `mock-evt-${q.id}`,
          completed_at: q.resolvedAt ?? q.createdAt,
          updated_at: q.resolvedAt ?? q.createdAt,
          cancelled_at: null,
        }));
      rawQuestsRef.current = mockQuests.map(stripQuestCompletionFields);
      completionsRef.current = mockCompletions;
      setCompletions(mockCompletions);
      setState({ quests: mockQuests });
      setTodayStr(todayDate);
      setTodayWeekday(toServerLocalDate(now, timezone || "UTC").weekday);
      setServerNowMs(now.getTime());
      setLoading(false);
      setError(false);
      return;
    }

    setLoading(true);
    try {
      // 1. Hydrate immediately from Capacitor Preferences vault + offline queues
      await hydrateOfflineQuestQueueFromVault(userId);
      const [cachedGameState, cachedCompletions, pendingCompletionEvents] = await Promise.all([
        readCachedGameState(userId),
        readCachedCompletions(userId),
        readPendingCompletionsQueue(userId),
      ]);
      const pendingQuestQueue = readOfflineQuestQueue(userId);
      if (cachedGameState.quests.length > 0 || cachedCompletions.rows.length > 0) {
        const localRawQuests =
          pendingQuestQueue.length > 0
            ? applyOfflineQueueLocally(cachedGameState.quests, pendingQuestQueue)
            : cachedGameState.quests;
        const localEffectiveCompletions = applyPendingCompletionsLocally(
          cachedCompletions.rows,
          pendingCompletionEvents,
        );
        rawQuestsRef.current = localRawQuests;
        completionsRef.current = localEffectiveCompletions;
        setCompletions(localEffectiveCompletions);
        setState({ quests: hydrateQuestsWithCompletions(localRawQuests, localEffectiveCompletions) });
      }

      // 2. Flush offline quest & completion queues on open before reading deltas
      await flushOfflineQuestQueue(userId);
      const flushedCompletions = await flushCompletionQueue(userId);
      let workingCompletions = cachedCompletions.rows;
      let nextSyncCursor = cachedCompletions.lastSyncAt;
      if (flushedCompletions.syncedCount > 0 && flushedCompletions.returnedRows.length > 0) {
        workingCompletions = mergeCompletionDeltas(workingCompletions, flushedCompletions.returnedRows);
        for (const r of flushedCompletions.returnedRows) {
          if (r.updated_at && (!nextSyncCursor || r.updated_at > nextSyncCursor)) {
            nextSyncCursor = r.updated_at;
          }
        }
      }

      for (let attempt = 0; attempt < attempts; attempt++) {
        // 3. Delta check on game_state: compare updated_at before fetching full quests JSON
        let rawQuests = cachedGameState.quests;
        let nextGameStateUpdatedAt = cachedGameState.updatedAt;
        let fetchedGameStateOk = false;

        if (cachedGameState.updatedAt) {
          const { data: meta, error: metaErr } = await supabase
            .from("game_state")
            .select("updated_at")
            .eq("user_id", userId)
            .maybeSingle();

          if (!metaErr && meta && meta.updated_at === cachedGameState.updatedAt) {
            fetchedGameStateOk = true;
          } else if (!metaErr) {
            const { data, error: dbError } = await supabase
              .from("game_state")
              .select("quests, updated_at")
              .eq("user_id", userId)
              .maybeSingle();
            if (!dbError && data) {
              rawQuests = Array.isArray(data.quests) ? (data.quests as unknown as Quest[]) : [];
              nextGameStateUpdatedAt = data.updated_at ?? null;
              fetchedGameStateOk = true;
            }
          }
        } else {
          const { data, error: dbError } = await supabase
            .from("game_state")
            .select("quests, updated_at")
            .eq("user_id", userId)
            .maybeSingle();
          if (!dbError && data) {
            rawQuests = Array.isArray(data.quests) ? (data.quests as unknown as Quest[]) : [];
            nextGameStateUpdatedAt = data.updated_at ?? null;
            fetchedGameStateOk = true;
          }
        }

        if (fetchedGameStateOk) {
          // 4. Delta read on completions (only rows updated since lastSyncAt)
          try {
            const deltaRes = await fetchCompletionDeltas(userId, nextSyncCursor);
            workingCompletions = mergeCompletionDeltas(workingCompletions, deltaRes.rows);
            if (deltaRes.maxUpdatedAt) {
              nextSyncCursor = deltaRes.maxUpdatedAt;
            }
            await writeCachedCompletions(userId, {
              rows: workingCompletions,
              lastSyncAt: nextSyncCursor,
            });
          } catch (compErr) {
            console.warn("[useDashboardData] Completions delta read warning:", compErr);
          }

          const remainingPendingCompletions = await readPendingCompletionsQueue(userId);
          const effectiveCompletions = applyPendingCompletionsLocally(
            workingCompletions,
            remainingPendingCompletions,
          );

          const pendingQueue = readOfflineQuestQueue(userId);
          const loadedQuests = (pendingQueue.length > 0
            ? applyOfflineQueueLocally(rawQuests, pendingQueue)
            : rawQuests
          ).map(stripQuestCompletionFields);

          await writeCachedGameState(userId, {
            quests: loadedQuests,
            updatedAt: nextGameStateUpdatedAt,
          });

          const serverLocal = await getServerLocalDate(timezone);
          setTodayStr(serverLocal.dateStr);
          setTodayWeekday(serverLocal.weekday);
          setServerNowMs(serverLocal.instant.getTime());

          // Phase A/B Rule 5: No explicit "failed" marks and no client-side sweep for misses;
          // a sweep may only create new recurring quest occurrences for today.
          const hydratedForSweep = hydrateQuestsWithCompletions(loadedQuests, effectiveCompletions);
          const toCreateRaw = nextOccurrencesToCreate(
            hydratedForSweep,
            serverLocal.dateStr,
            serverLocal.weekday,
            serverLocal.instant,
            timezone || "UTC",
          );
          const toCreate = toCreateRaw.map(stripQuestCompletionFields);
          const sweptRawQuests = toCreate.length > 0 ? [...loadedQuests, ...toCreate] : loadedQuests;

          rawQuestsRef.current = sweptRawQuests;
          completionsRef.current = effectiveCompletions;
          setCompletions(effectiveCompletions);
          setState({ quests: hydrateQuestsWithCompletions(sweptRawQuests, effectiveCompletions) });
          setError(false);
          setLoading(false);

          if (toCreate.length > 0) {
            await executeOrQueueQuestMutation(userId, {
              op: "sweep",
              expireIds: [],
              createQuests: toCreate,
            }).catch((err) => console.warn("[useDashboardData] Sweep mutation warning:", err));
          }
          return;
        }
        if (attempt < attempts - 1) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }

      // Offline fallback: stay operational from Capacitor Preferences cache without erroring if cache exists
      if (cachedGameState.quests.length > 0) {
        setError(false);
        setLoading(false);
        return;
      }

      const fallbackPending = readOfflineQuestQueue(userId);
      if (fallbackPending.length > 0) {
        setState((prev) => ({
          quests: applyOfflineQueueLocally(Array.isArray(prev?.quests) ? prev.quests : [], fallbackPending),
        }));
      }
      setError(true);
      setLoading(false);
    } catch {
      setError(rawQuestsRef.current.length > 0 ? false : true);
      setLoading(false);
    }
  }, [userId, timezone]);

  const commitSyncedCompletionRows = useCallback(async (returnedRows: CompletionRow[]) => {
    if (!userId || returnedRows.length === 0) return;
    const pendingNow = await readPendingCompletionsQueue(userId);
    const cachedComp = await readCachedCompletions(userId);
    const mergedServer = mergeCompletionDeltas(cachedComp.rows, returnedRows);
    const nextCursor = returnedRows.reduce(
      (max, r) => (r.updated_at && (!max || r.updated_at > max) ? r.updated_at : max),
      cachedComp.lastSyncAt,
    );
    await writeCachedCompletions(userId, {
      rows: mergedServer,
      lastSyncAt: nextCursor,
    });
    const effective = applyPendingCompletionsLocally(mergedServer, pendingNow);
    completionsRef.current = effective;
    setCompletions(effective);
    if (rawQuestsRef.current.length > 0) {
      setState({ quests: hydrateQuestsWithCompletions(rawQuestsRef.current, effective) });
    }
  }, [userId]);

  const flushPendingWrites = useCallback(async () => {
    if (!userId || (import.meta.env.DEV && userId === "dev-mock-user")) {
      return { syncedCount: 0, remainingCount: 0 };
    }
    cancelScheduledCompletionFlush();
    await flushOfflineQuestQueue(userId);
    const res = await flushCompletionQueue(userId);
    if (res.syncedCount > 0 && res.returnedRows.length > 0) {
      await commitSyncedCompletionRows(res.returnedRows);
    }
    return { syncedCount: res.syncedCount, remainingCount: res.remainingCount };
  }, [userId, commitSyncedCompletionRows]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!userId || (import.meta.env.DEV && userId === "dev-mock-user") || typeof window === "undefined") return;
    const handleOnline = () => {
      void flushPendingWrites().then((res) => {
        if (res.syncedCount > 0) {
          void load();
        }
      });
    };
    const handleVisibilityOrHide = () => {
      if (document.visibilityState === "hidden") {
        void flushPendingWrites();
      }
    };
    const handlePageHide = () => {
      void flushPendingWrites();
    };
    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibilityOrHide);
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      cancelScheduledCompletionFlush();
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibilityOrHide);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [userId, load, flushPendingWrites]);

  const persistMutations = useCallback(async (mutations: QuestMutationPayload[]) => {
    if (!userId) return { error: null };
    try {
      for (const m of mutations) {
        const res = await executeOrQueueQuestMutation(userId, m);
        if (!res.queued && res.quests) {
          const cleanDefs = res.quests.map(stripQuestCompletionFields);
          rawQuestsRef.current = cleanDefs;
          const cached = await readCachedGameState(userId);
          await writeCachedGameState(userId, { quests: cleanDefs, updatedAt: cached.updatedAt });
          setState({ quests: hydrateQuestsWithCompletions(cleanDefs, completionsRef.current) });
        } else if (res.queued) {
          const updatedDefs = (rawQuestsRef.current.length > 0 ? rawQuestsRef.current : []).map(
            stripQuestCompletionFields,
          );
          const cached = await readCachedGameState(userId);
          await writeCachedGameState(userId, { quests: updatedDefs, updatedAt: cached.updatedAt });
        }
      }
      return { error: null };
    } catch (err) {
      await load();
      return { error: err instanceof Error ? err : new Error(String(err)) };
    }
  }, [userId, load]);

  const completeQuests = useCallback(async (
    questIds: string[],
    opts?: {
      flushNow?: boolean;
      dayKeyOverride?: string;
      completionMetaById?: Record<string, { completedAt?: string; dayKey?: string }>;
    },
  ) => {
    const uniqueIds = Array.from(new Set(questIds.filter(Boolean)));
    if (!userId || writeLockRef.current || uniqueIds.length === 0) return { error: null };

    const targetSet = new Set(uniqueIds);
    const toComplete = state.quests.filter(
      (item) => targetSet.has(item.id) && !item.completed && !item.failed
    );
    if (toComplete.length === 0) return { error: null };

    // Phase B.7: Offline/device timestamps come from the device; day_key comes from device time + stored timezone.
    // Preserve widget tap timestamps when provided so late app opens never rewrite earlier widget completions.
    const deviceIso = new Date().toISOString();
    writeLockRef.current = true;
    setSaving(true);

    let workingCompletions = completionsRef.current;
    for (const item of toComplete) {
      const meta = opts?.completionMetaById?.[item.id];
      const evt = buildCompletionEvent({
        questId: item.id,
        timezone: timezone || "UTC",
        deviceTimestamp: meta?.completedAt ?? deviceIso,
        dayKeyOverride: meta?.dayKey ?? opts?.dayKeyOverride,
        units: 1,
        cancelledAt: null,
      });
      await enqueueCompletionEvent(userId, evt);
      workingCompletions = applyPendingCompletionsLocally(workingCompletions, [evt]);
    }

    completionsRef.current = workingCompletions;
    setCompletions(workingCompletions);

    const baseDefinitions = rawQuestsRef.current.length > 0
      ? rawQuestsRef.current
      : state.quests.map(stripQuestCompletionFields);
    rawQuestsRef.current = baseDefinitions;
    setState({ quests: hydrateQuestsWithCompletions(baseDefinitions, workingCompletions) });

    if (opts?.flushNow) {
      await flushPendingWrites();
    } else {
      scheduleDebouncedCompletionFlush(
        userId,
        (returnedRows) => {
          void commitSyncedCompletionRows(returnedRows);
        },
        1500,
        () => flushOfflineQuestQueue(userId),
      );
    }

    writeLockRef.current = false;
    setSaving(false);
    return { error: null };
  }, [state.quests, userId, timezone, flushPendingWrites, commitSyncedCompletionRows]);

  const completeQuest = useCallback(async (
    questId: string,
    opts?: { flushNow?: boolean; dayKeyOverride?: string },
  ) => {
    return completeQuests([questId], opts);
  }, [completeQuests]);

  const undoCompletion = useCallback(async (questId: string, dayKey?: string) => {
    if (!userId || !questId) return { error: null };
    const cancelledIso = new Date().toISOString();
    const existing = completionsRef.current.find(
      (c) => c.quest_id === questId && !c.cancelled_at && (!dayKey || c.day_key === dayKey),
    );
    const evt = buildCompletionEvent({
      questId,
      timezone: timezone || "UTC",
      deviceTimestamp: existing?.completed_at ?? cancelledIso,
      dayKeyOverride: dayKey ?? existing?.day_key,
      units: existing?.units ?? 1,
      cancelledAt: cancelledIso,
    });
    await enqueueCompletionEvent(userId, evt);
    const updatedCompletions = applyPendingCompletionsLocally(completionsRef.current, [evt]);
    completionsRef.current = updatedCompletions;
    setCompletions(updatedCompletions);
    const baseDefinitions = rawQuestsRef.current.length > 0
      ? rawQuestsRef.current
      : state.quests.map(stripQuestCompletionFields);
    setState({ quests: hydrateQuestsWithCompletions(baseDefinitions, updatedCompletions) });

    scheduleDebouncedCompletionFlush(
      userId,
      (returnedRows) => {
        void commitSyncedCompletionRows(returnedRows);
      },
      1500,
      () => flushOfflineQuestQueue(userId),
    );
    return { error: null };
  }, [userId, timezone, state.quests, commitSyncedCompletionRows]);

  // Founder Decision (Cancel/abandon chunk): an honest way to say "I'm
  // not doing this" — distinct from letting a Quest silently expire.
  // Deliberately narrower than completion/expiry:
  //   - Only a currently-active, unresolved Quest can be cancelled (not
  //     one already completed or failed — those are settled facts, not
  //     reversible).
  //   - Only a one-shot Quest (no seriesId). A recurring series has its
  //     own correct lifecycle (an occurrence resolves, the series
  //     continues on its next eligible day) — "cancelling" one
  //     occurrence of a series is a different, larger decision (does the
  //     whole series stop? just this occurrence?) that isn't asked for
  //     here and isn't invented.
  // The cancelled Quest is removed from the array entirely, not marked
  // with a new "cancelled" status. This keeps every existing evidence
  // computation (deriveTrajectory, deriveGoalStats, occupiesActiveSlot,
  // guidance) correct with zero changes — a withdrawn commitment was
  // never evidence of anything, so it's as if it had not been made,
  // exactly like discarding an unsent draft. Non-punitive by
  // construction: a cancelled Quest cannot appear as a "miss" anywhere,
  // because deriveTrajectory's evidence rule only ever sees
  // completed/failed Quests, and this one is neither.
  const deleteSeries = useCallback(async (seriesId: string) => {
    if (!userId || writeLockRef.current || !seriesId) return { error: null };
    const seriesItems = state.quests.filter((item) => item.seriesId === seriesId);
    if (seriesItems.length === 0) return { error: null };

    const unresolvedIds = new Set(
      seriesItems.filter((item) => !item.completed && !item.failed).map((item) => item.id),
    );
    const resolvedItems = seriesItems.filter((item) => item.completed || item.failed);

    const nextQuests = state.quests
      .filter((item) => !unresolvedIds.has(item.id))
      .map((item) => {
        if (item.seriesId !== seriesId) return item;
        const copy = { ...item };
        delete copy.recurrenceDays;
        delete copy.seriesId;
        return copy;
      });

    const mutations: QuestMutationPayload[] = [
      ...Array.from(unresolvedIds).map((id) => ({ op: "delete" as const, questId: id })),
      ...resolvedItems.map((item) => ({
        op: "patch" as const,
        questId: item.id,
        updates: { recurrenceDays: null, seriesId: null },
      })),
    ];

    writeLockRef.current = true;
    setSaving(true);
    setState((prev) => ({ ...prev, quests: nextQuests }));
    const { error: dbError } = await persistMutations(mutations);
    writeLockRef.current = false;
    setSaving(false);
    return { error: dbError };
  }, [persistMutations, state.quests, userId]);

  const cancelQuest = useCallback(async (questId: string) => {
    if (!userId || writeLockRef.current) return { error: null };
    const quest = state.quests.find((item) => item.id === questId);
    if (!quest || quest.completed || quest.failed) return { error: null };

    if (quest.seriesId) {
      return deleteSeries(quest.seriesId);
    }

    const nextQuests = state.quests.filter((item) => item.id !== questId);

    writeLockRef.current = true;
    setSaving(true);
    setState((prev) => ({ ...prev, quests: nextQuests }));
    const { error: dbError } = await persistMutations([{ op: "delete", questId }]);
    writeLockRef.current = false;
    setSaving(false);
    return { error: dbError };
  }, [deleteSeries, persistMutations, state, userId]);

  const updateQuest = useCallback(async (
    questId: string,
    updates: {
      title?: string;
      priority?: Quest["priority"];
      role?: QuestRole;
      linkedToGoal?: boolean;
      goalName?: string;
      cadence?: CadencePreset;
      customDays?: number[];
      scheduledFor?: string | null;
    }
  ) => {
    if (!userId || writeLockRef.current) return { error: null };
    const safeQuests = Array.isArray(state?.quests) ? state.quests.filter(Boolean) : [];
    const quest = safeQuests.find((item) => item.id === questId);
    if (!quest || quest.completed || quest.failed) return { error: null };

    if (updates.title !== undefined && !updates.title.trim()) {
      return { error: new Error("Task title cannot be empty.") };
    }

    const serverLocal = await getServerLocalDate(timezone);
    const effectiveRole = updates.role ?? getQuestRole(quest);
    if (
      updates.scheduledFor &&
      updates.scheduledFor > serverLocal.dateStr &&
      effectiveRole === "focus"
    ) {
      return {
        error: new Error("Your Primary Focus stays locked to today and cannot be rescheduled."),
      };
    }

    const activeOthers = safeQuests.filter(
      (q) => q.id !== questId && occupiesActiveSlot(q, serverLocal.dateStr, timezone || "UTC")
    );

    if (updates.role !== undefined && updates.role !== getQuestRole(quest)) {
      if (updates.role === "focus") {
        const hasActiveFocus = activeOthers.some((q) => getQuestRole(q) === "focus");
        const hasCompletedFocusToday = safeQuests.some(
          (q) =>
            q.id !== questId &&
            getQuestRole(q) === "focus" &&
            q.completed &&
            isQuestResolvedToday(q, serverLocal.dateStr, timezone || "UTC")
        );
        if (hasActiveFocus || hasCompletedFocusToday) {
          return { error: new Error("Primary focus slot is already occupied.") };
        }
      } else {
        const routineCount = activeOthers.filter((q) => getQuestRole(q) === "routine").length;
        if (routineCount >= MAX_ROUTINE_SLOTS) {
          return { error: new Error("Supporting routine slots are already full (max 5).") };
        }
      }
    }

    const movingDeferredRoutineToToday =
      effectiveRole === "routine" &&
      updates.scheduledFor === null &&
      !occupiesActiveSlot(quest, serverLocal.dateStr, timezone || "UTC");
    if (movingDeferredRoutineToToday) {
      const routineCount = activeOthers.filter((q) => getQuestRole(q) === "routine").length;
      if (routineCount >= MAX_ROUTINE_SLOTS) {
        return { error: new Error("Today's 5 supporting routine slots are currently full.") };
      }
    }

    let nextSeriesId = quest.seriesId;
    let nextRecurrenceDays = quest.recurrenceDays;
    const cadenceUpdated = updates.cadence !== undefined;

    if (cadenceUpdated) {
      const resolvedDays = resolveRecurrenceDays(
        updates.cadence!,
        updates.customDays ?? [],
        serverLocal.weekday
      );
      if (!resolvedDays || resolvedDays.length === 0) {
        nextSeriesId = undefined;
        nextRecurrenceDays = undefined;
      } else {
        nextSeriesId = quest.seriesId ?? crypto.randomUUID();
        nextRecurrenceDays = resolvedDays;
      }
    }

    const oldSeriesId = quest.seriesId;
    const detachedToOnce =
      cadenceUpdated && (!nextRecurrenceDays || nextRecurrenceDays.length === 0);
    const oldSeriesQuests = oldSeriesId
      ? safeQuests.filter((q) => q.seriesId === oldSeriesId)
      : [];
    const maxOldCreatedAt = oldSeriesQuests.reduce(
      (max, q) => ((q.createdAt || "") > max ? q.createdAt || "" : max),
      "",
    );
    const shouldUpdateSiblingSchedule = (item: Quest) =>
      !item.completed && !item.failed
        ? true
        : (item.createdAt || "") === maxOldCreatedAt;

    const nextQuests = safeQuests.map((item) => {
      if (item.id === questId) {
        const nextLinked = updates.linkedToGoal ?? item.linkedToGoal;
        const resolvedGoalName = nextLinked
          ? (updates.goalName !== undefined ? updates.goalName : item.goalName)
          : undefined;
        const todayAnchor = resolveScheduledForOnToday(
          item.createdAt,
          serverLocal.dateStr,
          timezone || "UTC",
        );
        const updatedItem: Quest = {
          ...item,
          ...(updates.title !== undefined ? { title: updates.title.trim() } : {}),
          ...(updates.priority !== undefined ? { priority: updates.priority } : {}),
          ...(updates.role !== undefined ? { role: updates.role } : {}),
          ...(updates.linkedToGoal !== undefined ? { linkedToGoal: updates.linkedToGoal } : {}),
          goalName: resolvedGoalName,
        };
        if (effectiveRole === "focus") {
          if (todayAnchor) {
            updatedItem.scheduledFor = todayAnchor;
          } else {
            delete updatedItem.scheduledFor;
          }
        } else if (updates.scheduledFor === null) {
          if (todayAnchor) {
            updatedItem.scheduledFor = todayAnchor;
          } else {
            delete updatedItem.scheduledFor;
          }
        } else if (updates.scheduledFor !== undefined) {
          if (updates.scheduledFor) {
            updatedItem.scheduledFor = updates.scheduledFor;
          } else if (todayAnchor) {
            updatedItem.scheduledFor = todayAnchor;
          } else {
            delete updatedItem.scheduledFor;
          }
        }
        if (cadenceUpdated) {
          if (nextSeriesId && nextRecurrenceDays) {
            updatedItem.seriesId = nextSeriesId;
            updatedItem.recurrenceDays = nextRecurrenceDays;
          } else {
            delete updatedItem.seriesId;
            delete updatedItem.recurrenceDays;
          }
        }
        return updatedItem;
      }

      // When converting a recurring routine to "Once", strip seriesId & recurrenceDays across all
      // occurrences so the series never resurrects. For non-Once schedule updates, only update open
      // and latest occurrences so historical closed occurrences preserve their true past schedule.
      if (cadenceUpdated && oldSeriesId && item.seriesId === oldSeriesId) {
        if (!detachedToOnce && nextRecurrenceDays && nextRecurrenceDays.length > 0) {
          return shouldUpdateSiblingSchedule(item)
            ? { ...item, recurrenceDays: nextRecurrenceDays }
            : item;
        }
        if (detachedToOnce) {
          const cleared = { ...item };
          delete cleared.recurrenceDays;
          delete cleared.seriesId;
          return cleared;
        }
      }

      return item;
    });

    writeLockRef.current = true;
    setSaving(true);
    setState((prev) => ({ ...prev, quests: nextQuests }));
    const updatedTarget = nextQuests.find((item) => item.id === questId);
    const mutations: QuestMutationPayload[] = updatedTarget
      ? [{ op: "upsert", quest: updatedTarget }]
      : [];
    if (cadenceUpdated && oldSeriesId) {
      for (const sibling of nextQuests) {
        const orig = safeQuests.find((q) => q.id === sibling.id);
        if (!orig || sibling.id === questId || orig.seriesId !== oldSeriesId) continue;
        if (detachedToOnce) {
          mutations.push({
            op: "patch",
            questId: sibling.id,
            updates: { recurrenceDays: null, seriesId: null },
          });
        } else if (shouldUpdateSiblingSchedule(orig)) {
          mutations.push({
            op: "patch",
            questId: sibling.id,
            updates: { recurrenceDays: sibling.recurrenceDays ?? null },
          });
        }
      }
    }
    const { error: dbError } = await persistMutations(mutations);
    writeLockRef.current = false;
    setSaving(false);
    return { error: dbError };
  }, [persistMutations, state, userId, timezone]);

  // Reschedule a supporting routine to tomorrow or a chosen future date.
  // Primary Focus tasks are strictly locked to today and cannot be deferred.
  const rescheduleQuest = useCallback(async (questId: string, targetDateStr?: string) => {
    if (!userId || writeLockRef.current) return { scheduledFor: null as string | null, error: null };
    const safeQuests = Array.isArray(state?.quests) ? state.quests.filter(Boolean) : [];
    const target = safeQuests.find((item) => item.id === questId);
    if (!target || target.completed || target.failed) {
      return { scheduledFor: null, error: null };
    }
    if (getQuestRole(target) === "focus") {
      return {
        scheduledFor: null,
        error: new Error("Primary Focus tasks are locked to today and cannot be rescheduled."),
      };
    }

    const serverLocal = await getServerLocalDate(timezone);
    const nextDateStr =
      targetDateStr && targetDateStr >= serverLocal.dateStr
        ? targetDateStr
        : addDaysToDateStr(serverLocal.dateStr, 1);
    const movingBackToToday = nextDateStr === serverLocal.dateStr;

    if (movingBackToToday) {
      const activeRoutinesCount = safeQuests.filter(
        (q) =>
          q.id !== questId &&
          getQuestRole(q) === "routine" &&
          occupiesActiveSlot(q, serverLocal.dateStr, timezone || "UTC")
      ).length;
      if (activeRoutinesCount >= MAX_ROUTINE_SLOTS) {
        return {
          scheduledFor: null,
          error: new Error("Today's 5 supporting routine slots are currently full."),
        };
      }
    }

    const todayAnchor = movingBackToToday
      ? resolveScheduledForOnToday(target.createdAt, serverLocal.dateStr, timezone || "UTC")
      : null;

    const nextQuests = safeQuests.map((item) => {
      if (item.id !== questId) return item;
      if (movingBackToToday) {
        if (todayAnchor) {
          return { ...item, scheduledFor: todayAnchor };
        }
        const rest = { ...item };
        delete rest.scheduledFor;
        return rest;
      }
      return { ...item, scheduledFor: nextDateStr };
    });

    const persistedScheduledFor = movingBackToToday ? todayAnchor : nextDateStr;
    writeLockRef.current = true;
    setSaving(true);
    setState((prev) => ({ ...prev, quests: nextQuests }));
    const { error: dbError } = await persistMutations([
      {
        op: "patch",
        questId,
        updates: { scheduledFor: persistedScheduledFor },
      },
    ]);
    writeLockRef.current = false;
    setSaving(false);
    return { scheduledFor: movingBackToToday ? null : nextDateStr, error: dbError };
  }, [persistMutations, state, userId, timezone]);

  // One-Tap Bump (Recalibrate): Forgiving rescheduling that keeps Primary
  // Focus and Essential items anchored today while moving active routines
  // to T+1 (tomorrow) using server-authoritative calendar math.
  const recalibrateSchedule = useCallback(async () => {
    if (!userId || writeLockRef.current) return { shiftedCount: 0, error: null };

    const serverLocal = await getServerLocalDate(timezone);
    const tomorrowStr = addDaysToDateStr(serverLocal.dateStr, 1);

    let shiftedCount = 0;
    const shiftedIds: string[] = [];
    const safeQuests = Array.isArray(state?.quests) ? state.quests.filter(Boolean) : [];
    const nextQuests = safeQuests.map((item) => {
      if (!occupiesActiveSlot(item, serverLocal.dateStr, timezone || "UTC")) return item;
      if (getQuestRole(item) === "focus" || item.priority === "Essential") return item;
      if (item.scheduledFor && item.scheduledFor >= tomorrowStr) return item;
      shiftedCount += 1;
      shiftedIds.push(item.id);
      return {
        ...item,
        scheduledFor: tomorrowStr,
      };
    });

    if (shiftedCount === 0) return { shiftedCount: 0, error: null };

    writeLockRef.current = true;
    setSaving(true);
    setState((prev) => ({ ...prev, quests: nextQuests }));
    const mutations: QuestMutationPayload[] = shiftedIds.map((id) => ({
      op: "patch",
      questId: id,
      updates: { scheduledFor: tomorrowStr },
    }));
    const { error: dbError } = await persistMutations(mutations);
    writeLockRef.current = false;
    setSaving(false);
    return { shiftedCount, error: dbError };
  }, [persistMutations, state, userId, timezone]);

  // Founder Decision (Quest domain model cleanup chunk): xpReward and
  // creditReward — RPG-era fields with no live consumer, fixed unseen
  // defaults previously set here (25/10) only because the Quest type
  // required them — are removed from the Quest model as of this chunk.
  // Nothing in the live app ever read them; the last write site was this
  // object literal.
  const commitToTodaysQuest = useCallback(async (
    commitment: string,
    linkedToGoal = false,
    cadence: CadencePreset = "Once",
    customDays: number[] = [],
    priority: Quest["priority"] = "Essential",
    goalName?: string,
    role?: QuestRole
  ) => {
    const trimmed = commitment.trim();
    if (!userId || writeLockRef.current || !trimmed) return { error: null };
    const serverLocal = await getServerLocalDate(timezone);

    const safeQuests = Array.isArray(state?.quests) ? state.quests.filter(Boolean) : [];
    const active = safeQuests.filter((q) => occupiesActiveSlot(q, serverLocal.dateStr, timezone || "UTC"));
    if (active.length >= MAX_ACTIVE_QUESTS) return { error: new Error("Commitment cap reached (6 active commitments max).") };

    const resolvedRole: QuestRole = role ?? (cadence === "Once" && priority === "Essential" ? "focus" : "routine");
    const activeFocus = active.filter((q) => getQuestRole(q) === "focus");
    const activeRoutines = active.filter((q) => getQuestRole(q) === "routine");

    if (resolvedRole === "focus" && activeFocus.length >= MAX_FOCUS_SLOTS) {
      return { error: new Error("Primary focus slot is already occupied.") };
    }
    if (resolvedRole === "routine" && activeRoutines.length >= MAX_ROUTINE_SLOTS) {
      return { error: new Error("Supporting routine slots are already full (max 5).") };
    }

    const recurrenceDays = resolveRecurrenceDays(cadence, customDays, serverLocal.weekday);
    const isRecurring = Boolean(recurrenceDays && recurrenceDays.length > 0) || (resolvedRole === "routine" && cadence !== "Once");
    const finalRecurrenceDays = recurrenceDays && recurrenceDays.length > 0
      ? recurrenceDays
      : (isRecurring ? [0, 1, 2, 3, 4, 5, 6] : undefined);

    const quest: Quest = {
      id: crypto.randomUUID(),
      title: trimmed,
      priority,
      role: resolvedRole,
      timeFrame: "Today",
      linkedToGoal,
      ...(linkedToGoal && goalName ? { goalName } : {}),
      completed: false,
      failed: false,
      createdAt: serverLocal.instant.toISOString(),
      ...(finalRecurrenceDays ? { seriesId: crypto.randomUUID(), recurrenceDays: finalRecurrenceDays } : {}),
    };

    const nextQuests = [...safeQuests, quest];
    writeLockRef.current = true;
    setSaving(true);
    setState((prev) => ({ ...prev, quests: nextQuests }));
    const { error: dbError } = await persistMutations([{ op: "upsert", quest }]);
    writeLockRef.current = false;
    setSaving(false);
    return { error: dbError };
  }, [persistMutations, state, userId, timezone]);

  const seedOnboardingRoutines = useCallback(async (
    routines: Array<string | { title: string; recurrenceDays?: number[] }>,
    goalName: string,
    opts?: { focusTitle?: string; focusRecurrenceDays?: number[] },
  ) => {
    const trimmedGoal = (goalName || "").trim();
    const trimmedFocus = (opts?.focusTitle || "").trim() || trimmedGoal;
    if (!userId || (!trimmedGoal && !trimmedFocus && routines.length === 0)) {
      return { error: null };
    }

    const serverLocal = await getServerLocalDate(timezone);
    const createdIso = serverLocal.instant.toISOString();

    // Fetch authoritative current quests from Supabase so newly registered accounts
    // never race against stale React state or uncommitted game_state rows.
    const { data: rowData, error: fetchErr } = await supabase
      .from("game_state")
      .select("quests")
      .eq("user_id", userId)
      .maybeSingle();

    const dbQuests =
      !fetchErr && rowData && Array.isArray(rowData.quests)
        ? (rowData.quests as unknown as Quest[]).filter(Boolean)
        : null;
    const safeQuests =
      dbQuests ?? (Array.isArray(state?.quests) ? state.quests.filter(Boolean) : []);

    const newQuests: Quest[] = [];

    // Seed today's Primary Focus commitment if none exists yet
    const hasFocusQuest = safeQuests.some((q) => getQuestRole(q) === "focus" && !q.failed);
    if (!hasFocusQuest && trimmedFocus) {
      const focusDays =
        opts?.focusRecurrenceDays && opts.focusRecurrenceDays.length > 0
          ? opts.focusRecurrenceDays
          : undefined;
      newQuests.push({
        id: crypto.randomUUID(),
        title: trimmedFocus,
        priority: "Essential",
        role: "focus" as QuestRole,
        timeFrame: "Today",
        linkedToGoal: Boolean(trimmedGoal),
        ...(trimmedGoal ? { goalName: trimmedGoal } : {}),
        completed: false,
        failed: false,
        createdAt: createdIso,
        ...(focusDays ? { seriesId: crypto.randomUUID(), recurrenceDays: focusDays } : {}),
      });
    }

    // Seed up to 5 Supporting Routines, skipping any already seeded
    const existingTitles = new Set(safeQuests.map((q) => q.title.trim().toLowerCase()));
    const normalizedRoutines = routines
      .map((entry) =>
        typeof entry === "string"
          ? { title: entry.trim(), recurrenceDays: undefined }
          : { title: (entry.title || "").trim(), recurrenceDays: entry.recurrenceDays },
      )
      .filter((item) => item.title && !existingTitles.has(item.title.toLowerCase()))
      .slice(0, MAX_ROUTINE_SLOTS);

    for (const item of normalizedRoutines) {
      const days =
        item.recurrenceDays && item.recurrenceDays.length > 0
          ? item.recurrenceDays
          : [0, 1, 2, 3, 4, 5, 6];
      newQuests.push({
        id: crypto.randomUUID(),
        title: item.title,
        priority: "Important",
        role: "routine" as QuestRole,
        timeFrame: "Today",
        linkedToGoal: Boolean(trimmedGoal),
        goalName: trimmedGoal || undefined,
        completed: false,
        failed: false,
        createdAt: createdIso,
        seriesId: crypto.randomUUID(),
        recurrenceDays: days,
      });
    }

    if (newQuests.length === 0) return { error: null };

    const nextQuests = [...safeQuests, ...newQuests];
    writeLockRef.current = true;
    setSaving(true);
    setState({ quests: nextQuests });

    const { error: dbError } = await persistMutations([
      { op: "sweep", expireIds: [], createQuests: newQuests },
    ]);
    writeLockRef.current = false;
    setSaving(false);
    return { error: dbError };
  }, [persistMutations, state, userId, timezone]);

  const updateSeriesScheduleTargets = useCallback(async (seriesId: string, newRecurrenceDays: number[]) => {
    if (!userId || writeLockRef.current || !seriesId) return { error: null };

    const seriesItems = state.quests.filter((item) => item.seriesId === seriesId);
    const maxCreatedAt = seriesItems.reduce(
      (max, item) => ((item.createdAt || "") > max ? item.createdAt || "" : max),
      "",
    );
    const shouldPatch = (item: Quest) =>
      item.seriesId === seriesId &&
      ((!item.completed && !item.failed) || (item.createdAt || "") === maxCreatedAt);

    const nextQuests = state.quests.map((item) => {
      if (!shouldPatch(item)) return item;
      return {
        ...item,
        recurrenceDays: newRecurrenceDays,
      };
    });

    writeLockRef.current = true;
    setSaving(true);
    setState((prev) => ({ ...prev, quests: nextQuests }));
    const mutations: QuestMutationPayload[] = state.quests
      .filter(shouldPatch)
      .map((item) => ({
        op: "patch",
        questId: item.id,
        updates: { recurrenceDays: newRecurrenceDays },
      }));
    const { error: dbError } = await persistMutations(mutations);
    writeLockRef.current = false;
    setSaving(false);
    return { error: dbError };
  }, [persistMutations, state.quests, userId]);

  const updateSeriesRecurrence = useCallback(async (seriesId: string, newRecurrenceDays: number[]) => {
    return updateSeriesScheduleTargets(seriesId, newRecurrenceDays);
  }, [updateSeriesScheduleTargets]);

  const pauseSeries = useCallback(async (seriesId: string) => {
    return updateSeriesScheduleTargets(seriesId, []);
  }, [updateSeriesScheduleTargets]);

  const resumeSeries = useCallback(async (seriesId: string, recurrenceDays = [0, 1, 2, 3, 4, 5, 6]) => {
    return updateSeriesScheduleTargets(seriesId, recurrenceDays);
  }, [updateSeriesScheduleTargets]);

  const safeQuests = Array.isArray(state?.quests) ? state.quests.filter(Boolean) : [];

  const activeQuests = todayStr
    ? safeQuests.filter((q) => occupiesActiveSlot(q, todayStr, timezone || "UTC")).sort(comparePriorityThenCreatedAt)
    : [];

  const primaryFocusQuest = activeQuests.find((q) => getQuestRole(q) === "focus");
  const routineQuests = activeQuests.filter((q) => getQuestRole(q) === "routine");

  const completedFocusToday = todayStr
    ? safeQuests.find(
        (q) =>
          getQuestRole(q) === "focus" &&
          q.completed &&
          isQuestResolvedToday(q, todayStr, timezone || "UTC"),
      )
    : undefined;

  const lastMissedQuest = safeQuests
    .filter((q) => q.failed)
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""))[0];

  return {
    state,
    loading,
    error,
    saving,
    activeQuests,
    primaryFocusQuest,
    completedFocusToday,
    routineQuests,
    lastMissedQuest,
    completeQuest,
    completeQuests,
    cancelQuest,
    deleteSeries,
    updateQuest,
    updateSeriesRecurrence,
    pauseSeries,
    resumeSeries,
    rescheduleQuest,
    recalibrateSchedule,
    commitToTodaysQuest,
    seedOnboardingRoutines,
    reload: load,
    todayStr,
    todayWeekday,
    serverNowMs,
    completions,
    undoCompletion,
    flushPendingWrites,
  };
}

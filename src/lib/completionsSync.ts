import type { Quest } from "@/types/quest";
import { toLocalDateKey, type CompletionEvent } from "@/lib/paceEngine";
import {
  capacitorVaultBackend,
  readPendingCompletionsQueue,
  writePendingCompletionsQueue,
  type CompletionRow,
  type PendingCompletionEvent,
  type VaultStorageBackend,
} from "@/lib/localVault";

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Builds a replay-safe completion event using the device clock converted
 * through the user's stored IANA timezone (Phase B.7).
 */
export function buildCompletionEvent(params: {
  questId: string;
  timezone?: string | null;
  deviceTimestamp?: string | Date;
  dayKeyOverride?: string;
  units?: number;
  cancelledAt?: string | null;
  clientEventId?: string;
}): PendingCompletionEvent {
  const completedAtIso =
    params.deviceTimestamp instanceof Date
      ? params.deviceTimestamp.toISOString()
      : typeof params.deviceTimestamp === "string" && params.deviceTimestamp.trim()
        ? params.deviceTimestamp
        : new Date().toISOString();

  const dayKey =
    params.dayKeyOverride?.trim() || toLocalDateKey(completedAtIso, params.timezone || "UTC");

  return {
    quest_id: params.questId,
    day_key: dayKey,
    units: Math.max(1, Math.min(3, Math.round(params.units ?? 1))),
    client_event_id: params.clientEventId || generateUuid(),
    completed_at: completedAtIso,
    cancelled_at: params.cancelledAt ?? null,
  };
}

/**
 * Enqueues or updates a replay-safe completion event keyed by (quest_id, day_key).
 */
export async function enqueueCompletionEvent(
  userId: string,
  event: PendingCompletionEvent,
  backend: VaultStorageBackend = capacitorVaultBackend,
): Promise<PendingCompletionEvent[]> {
  const existing = await readPendingCompletionsQueue(userId, backend);
  const idx = existing.findIndex(
    (item) => item.quest_id === event.quest_id && item.day_key === event.day_key,
  );
  const next =
    idx >= 0
      ? existing.map((item, i) => (i === idx ? event : item))
      : [...existing, event];
  await writePendingCompletionsQueue(userId, next, backend);
  return next;
}

/**
 * Merges incremental delta rows returned from Supabase into cached completions
 * keyed by `(quest_id, day_key)`.
 */
export function mergeCompletionDeltas(
  existing: CompletionRow[],
  deltas: CompletionRow[],
): CompletionRow[] {
  const map = new Map<string, CompletionRow>();
  for (const row of existing) {
    if (!row?.quest_id || !row?.day_key) continue;
    map.set(`${row.quest_id}::${row.day_key}`, row);
  }
  for (const delta of deltas) {
    if (!delta?.quest_id || !delta?.day_key) continue;
    const key = `${delta.quest_id}::${delta.day_key}`;
    const prev = map.get(key);
    if (!prev || (delta.updated_at && (!prev.updated_at || delta.updated_at >= prev.updated_at))) {
      map.set(key, delta);
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    `${a.day_key}:${a.completed_at}`.localeCompare(`${b.day_key}:${b.completed_at}`),
  );
}

/**
 * Applies offline queued events on top of cached completions so UI & pace engine
 * reflect offline taps and 5s undo immediately before server sync.
 */
export function applyPendingCompletionsLocally(
  completions: CompletionRow[],
  pending: PendingCompletionEvent[],
): CompletionRow[] {
  if (pending.length === 0) return completions;
  const syntheticRows: CompletionRow[] = pending.map((evt) => ({
    id: evt.client_event_id,
    quest_id: evt.quest_id,
    day_key: evt.day_key,
    units: evt.units,
    client_event_id: evt.client_event_id,
    completed_at: evt.completed_at,
    updated_at: evt.cancelled_at ?? evt.completed_at,
    cancelled_at: evt.cancelled_at,
  }));
  return mergeCompletionDeltas(completions, syntheticRows);
}

/**
 * Converts Quest definitions + Completions table rows into pure CompletionEvent[]
 * for Phase A's `computeGoalPace`.
 */
export function deriveGoalCompletionEvents(
  quests: Quest[],
  completions: CompletionRow[],
  activeGoalName?: string | null,
): CompletionEvent[] {
  const safeQuests = Array.isArray(quests) ? quests.filter(Boolean) : [];
  const normalizedGoal = activeGoalName?.trim().toLowerCase() ?? "";

  const goalQuestIds = new Set<string>();
  for (const q of safeQuests) {
    if (!q.linkedToGoal) continue;
    if (normalizedGoal && q.goalName && q.goalName.trim().toLowerCase() !== normalizedGoal) {
      continue;
    }
    goalQuestIds.add(q.id);
  }

  return completions
    .filter((c) => c && goalQuestIds.has(c.quest_id))
    .map((c) => ({
      questId: c.quest_id,
      dayKey: c.day_key,
      completedAt: c.completed_at,
      units: c.units,
      cancelledAt: c.cancelled_at,
    }));
}

/**
 * Hydrates quest definitions with completion status derived strictly from the
 * `completions` ledger (without writing completion/failed flags back to `game_state`).
 */
export function hydrateQuestsWithCompletions(
  quests: Quest[],
  completions: CompletionRow[],
): Quest[] {
  const activeByQuestId = new Map<string, CompletionRow>();
  for (const row of completions) {
    if (!row || row.cancelled_at) continue;
    const prev = activeByQuestId.get(row.quest_id);
    if (!prev || row.completed_at > prev.completed_at) {
      activeByQuestId.set(row.quest_id, row);
    }
  }

  return quests.map((q) => {
    const comp = activeByQuestId.get(q.id);
    if (comp) {
      return {
        ...q,
        completed: true,
        failed: false,
        resolvedAt: comp.completed_at,
      };
    }
    return {
      ...q,
      completed: false,
      failed: false,
      resolvedAt: undefined,
    };
  });
}

export function stripQuestCompletionFields(quest: Quest): Quest {
  const clean = { ...quest };
  delete (clean as Partial<Quest>).completed;
  delete (clean as Partial<Quest>).failed;
  delete (clean as Partial<Quest>).resolvedAt;
  return clean;
}

export function isTransientSyncError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return true;
  }
  const msg = err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err ?? "");
  return /fetch|network|offline|timeout|connect|econn|502|503|504/i.test(msg);
}

/**
 * Flushes queued completion events in a single batched `sync_completions` RPC.
 */
export async function flushCompletionQueue(
  userId: string,
  options?: {
    backend?: VaultStorageBackend;
    syncFn?: (events: PendingCompletionEvent[]) => Promise<CompletionRow[]>;
  },
): Promise<{ syncedCount: number; remainingCount: number; returnedRows: CompletionRow[] }> {
  const backend = options?.backend ?? capacitorVaultBackend;
  if (!userId || (import.meta.env.DEV && userId === "dev-mock-user")) {
    return { syncedCount: 0, remainingCount: 0, returnedRows: [] };
  }

  const queue = await readPendingCompletionsQueue(userId, backend);
  if (queue.length === 0) {
    return { syncedCount: 0, remainingCount: 0, returnedRows: [] };
  }

  if (typeof navigator !== "undefined" && navigator.onLine === false && !options?.syncFn) {
    return { syncedCount: 0, remainingCount: queue.length, returnedRows: [] };
  }

  try {
    const rows = options?.syncFn
      ? await options.syncFn(queue)
      : await invokeSyncCompletionsRpc(queue);

    // Clear only events matching client_event_id that we just flushed (preserves concurrent taps)
    const flushedIds = new Set(queue.map((e) => e.client_event_id));
    const latestQueue = await readPendingCompletionsQueue(userId, backend);
    const remaining = latestQueue.filter((e) => !flushedIds.has(e.client_event_id));
    await writePendingCompletionsQueue(userId, remaining, backend);

    return {
      syncedCount: queue.length,
      remainingCount: remaining.length,
      returnedRows: rows,
    };
  } catch (err) {
    if (!isTransientSyncError(err)) {
      console.warn("[completionsSync] Completion flush error:", err);
    }
    const current = await readPendingCompletionsQueue(userId, backend);
    return { syncedCount: 0, remainingCount: current.length, returnedRows: [] };
  }
}

async function invokeSyncCompletionsRpc(events: PendingCompletionEvent[]): Promise<CompletionRow[]> {
  const { supabase } = await import("@/integrations/supabase/client");
  const { data, error } = await supabase.rpc("sync_completions", {
    p_events: events as unknown as never,
  });
  if (error) {
    throw new Error(error.message || "Failed to sync completions");
  }
  return Array.isArray(data) ? (data as unknown as CompletionRow[]) : [];
}

/**
 * Delta read helper: fetches only rows updated since `lastSyncAt` when a cursor exists,
 * keeping egress minimal on subsequent loads.
 */
export async function fetchCompletionDeltas(
  userId: string,
  lastSyncAt: string | null,
): Promise<{ rows: CompletionRow[]; isDelta: boolean; maxUpdatedAt: string | null }> {
  const { supabase } = await import("@/integrations/supabase/client");
  let query = supabase
    .from("completions")
    .select("id, quest_id, day_key, units, client_event_id, completed_at, updated_at, cancelled_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: true });

  const isDelta = Boolean(lastSyncAt);
  if (lastSyncAt) {
    query = query.gt("updated_at", lastSyncAt);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(error.message || "Failed to fetch completion deltas");
  }

  const rows = Array.isArray(data) ? (data as unknown as CompletionRow[]) : [];
  let maxUpdatedAt = lastSyncAt;
  for (const r of rows) {
    if (r.updated_at && (!maxUpdatedAt || r.updated_at > maxUpdatedAt)) {
      maxUpdatedAt = r.updated_at;
    }
  }
  return { rows, isDelta, maxUpdatedAt };
}

let pendingTimer: ReturnType<typeof setTimeout> | null = null;

export function scheduleDebouncedCompletionFlush(
  userId: string,
  onSynced?: (rows: CompletionRow[]) => void,
  delayMs = 1500,
  beforeFlush?: () => Promise<unknown>,
): void {
  if (pendingTimer) {
    clearTimeout(pendingTimer);
  }
  pendingTimer = setTimeout(() => {
    pendingTimer = null;
    void (beforeFlush ? beforeFlush().catch(() => undefined) : Promise.resolve())
      .then(() => flushCompletionQueue(userId))
      .then((res) => {
        if (res.syncedCount > 0 && onSynced) {
          onSynced(res.returnedRows);
        }
      });
  }, delayMs);
}

export function cancelScheduledCompletionFlush(): void {
  if (pendingTimer) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }
}

import type { Quest } from "@/types/quest";

export type QuestMutationPayload =
  | { op: "upsert"; quest: Quest }
  | {
      op: "patch";
      questId: string;
      updates: Record<string, unknown>;
      syncSeriesId?: string | null;
      syncRecurrenceDays?: number[] | null;
    }
  | { op: "delete"; questId: string }
  | { op: "sweep"; expireIds: string[]; createQuests: Quest[] };

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const QUEUE_KEY_PREFIX = "kinetic_offline_quest_queue_";
const MAX_QUEUED_MUTATIONS = 200;
const memoryQueueStore = new Map<string, string>();

function getDefaultStorage(): StorageLike {
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage;
  }
  return {
    getItem: (k) => memoryQueueStore.get(k) ?? null,
    setItem: (k, v) => {
      memoryQueueStore.set(k, v);
    },
    removeItem: (k) => {
      memoryQueueStore.delete(k);
    },
  };
}

function getQueueKey(userId: string): string {
  return `${QUEUE_KEY_PREFIX}${userId}`;
}

export function readOfflineQuestQueue(
  userId: string,
  storage: StorageLike = getDefaultStorage(),
): QuestMutationPayload[] {
  if (!userId) return [];
  try {
    const raw = storage.getItem(getQueueKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QuestMutationPayload[]) : [];
  } catch {
    return [];
  }
}

function writeOfflineQuestQueue(
  userId: string,
  queue: QuestMutationPayload[],
  storage: StorageLike = getDefaultStorage(),
): void {
  try {
    if (queue.length === 0) {
      storage.removeItem(getQueueKey(userId));
    } else {
      storage.setItem(getQueueKey(userId), JSON.stringify(queue.slice(-MAX_QUEUED_MUTATIONS)));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function enqueueOfflineQuestMutation(
  userId: string,
  mutation: QuestMutationPayload,
  storage: StorageLike = getDefaultStorage(),
): QuestMutationPayload[] {
  const existing = readOfflineQuestQueue(userId, storage);
  const next = [...existing, mutation];
  writeOfflineQuestQueue(userId, next, storage);
  return next;
}

export function clearOfflineQuestQueue(
  userId: string,
  storage: StorageLike = getDefaultStorage(),
): void {
  if (!userId) return;
  try {
    storage.removeItem(getQueueKey(userId));
  } catch {
    // Ignore storage errors
  }
}

export function applySingleMutationLocally(
  quests: Quest[],
  mutation: QuestMutationPayload,
): Quest[] {
  switch (mutation.op) {
    case "upsert": {
      const exists = quests.some((q) => q.id === mutation.quest.id);
      return exists
        ? quests.map((q) => (q.id === mutation.quest.id ? mutation.quest : q))
        : [...quests, mutation.quest];
    }
    case "patch": {
      return quests.map((q) => {
        if (q.id === mutation.questId) {
          const next = { ...q, ...mutation.updates } as Quest;
          if (mutation.updates.resolvedAt === null) {
            delete next.resolvedAt;
          }
          if (mutation.updates.recurrenceDays === null) {
            delete next.recurrenceDays;
          }
          if (mutation.updates.scheduledFor === null) {
            delete next.scheduledFor;
          }
          return next;
        }
        if (
          mutation.syncSeriesId &&
          q.seriesId === mutation.syncSeriesId &&
          !q.completed &&
          !q.failed
        ) {
          if (mutation.syncRecurrenceDays === null || mutation.syncRecurrenceDays === undefined) {
            const copy = { ...q };
            delete copy.recurrenceDays;
            return copy;
          }
          return { ...q, recurrenceDays: mutation.syncRecurrenceDays };
        }
        return q;
      });
    }
    case "delete": {
      return quests.filter((q) => q.id !== mutation.questId);
    }
    case "sweep": {
      const expireSet = new Set(mutation.expireIds);
      const nowIso = new Date().toISOString();
      const afterExpire = quests.map((q) =>
        expireSet.has(q.id) && !q.completed && !q.failed
          ? { ...q, failed: true, resolvedAt: nowIso }
          : q,
      );
      const existingIds = new Set(afterExpire.map((q) => q.id));
      const newOnes = mutation.createQuests.filter((q) => !existingIds.has(q.id));
      return [...afterExpire, ...newOnes];
    }
  }
}

export function applyOfflineQueueLocally(
  quests: Quest[],
  queue: QuestMutationPayload[],
): Quest[] {
  return queue.reduce((acc, item) => applySingleMutationLocally(acc, item), quests);
}

function isTransientNetworkFailure(err: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return true;
  }
  const msg = err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err ?? "");
  return /fetch|network|offline|timeout|connect|econn|502|503|504/i.test(msg);
}

async function invokeQuestMutationRpc(mutation: QuestMutationPayload): Promise<Quest[]> {
  const { supabase } = await import("@/integrations/supabase/client");
  const args: Record<string, unknown> = { p_op: mutation.op };

  if (mutation.op === "upsert") {
    args.p_quest = mutation.quest;
  } else if (mutation.op === "patch") {
    args.p_quest_id = mutation.questId;
    args.p_updates = mutation.updates;
    if (mutation.syncSeriesId !== undefined) args.p_sync_series_id = mutation.syncSeriesId;
    if (mutation.syncRecurrenceDays !== undefined) {
      args.p_sync_recurrence_days = mutation.syncRecurrenceDays;
    }
  } else if (mutation.op === "delete") {
    args.p_quest_id = mutation.questId;
  } else if (mutation.op === "sweep") {
    args.p_expire_ids = mutation.expireIds;
    args.p_create_quests = mutation.createQuests;
  }

  const { data, error } = await (supabase.rpc as unknown as (
    fn: string,
    rpcArgs: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message?: string } | null }>)("apply_quest_mutation", args);

  if (error) {
    throw new Error(error.message || "Quest mutation failed");
  }
  return Array.isArray(data) ? (data as Quest[]) : [];
}

export async function executeOrQueueQuestMutation(
  userId: string,
  mutation: QuestMutationPayload,
): Promise<{ queued: boolean; quests: Quest[] | null }> {
  if (!userId || userId === "dev-mock-user") {
    return { queued: false, quests: null };
  }

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    enqueueOfflineQuestMutation(userId, mutation);
    return { queued: true, quests: null };
  }

  // Flush any older pending items first to preserve strict causal ordering
  const pending = readOfflineQuestQueue(userId);
  if (pending.length > 0) {
    const flushed = await flushOfflineQuestQueue(userId);
    if (flushed.remainingCount > 0) {
      enqueueOfflineQuestMutation(userId, mutation);
      return { queued: true, quests: null };
    }
  }

  try {
    const quests = await invokeQuestMutationRpc(mutation);
    return { queued: false, quests };
  } catch (err) {
    if (isTransientNetworkFailure(err)) {
      enqueueOfflineQuestMutation(userId, mutation);
      return { queued: true, quests: null };
    }
    throw err;
  }
}

export async function flushOfflineQuestQueue(
  userId: string,
  storage: StorageLike = getDefaultStorage(),
): Promise<{ syncedCount: number; remainingCount: number; quests: Quest[] | null }> {
  if (!userId || userId === "dev-mock-user") {
    return { syncedCount: 0, remainingCount: 0, quests: null };
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    const q = readOfflineQuestQueue(userId, storage);
    return { syncedCount: 0, remainingCount: q.length, quests: null };
  }

  const queue = readOfflineQuestQueue(userId, storage);
  if (queue.length === 0) {
    return { syncedCount: 0, remainingCount: 0, quests: null };
  }

  let syncedCount = 0;
  let latestQuests: Quest[] | null = null;

  for (let i = 0; i < queue.length; i++) {
    try {
      latestQuests = await invokeQuestMutationRpc(queue[i]);
      syncedCount += 1;
    } catch (err) {
      if (isTransientNetworkFailure(err)) {
        writeOfflineQuestQueue(userId, queue.slice(i), storage);
        return {
          syncedCount,
          remainingCount: queue.length - i,
          quests: latestQuests,
        };
      }
      // Drop malformed/rejected non-transient mutation so it does not poison future syncs
      console.warn("[offlineSyncQueue] Dropping rejected queued mutation:", err);
    }
  }

  clearOfflineQuestQueue(userId, storage);
  return { syncedCount, remainingCount: 0, quests: latestQuests };
}

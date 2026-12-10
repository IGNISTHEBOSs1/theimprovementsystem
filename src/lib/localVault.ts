import { Preferences } from "@capacitor/preferences";
import type { Quest } from "@/types/quest";

/**
 * Phase B.6: Offline-critical data (cached cloud snapshots, sync cursors,
 * pending completion queues, and offline quest mutation queues) is persisted
 * in Capacitor Preferences (native SharedPreferences / UserDefaults on mobile)
 * rather than relying on browser UI localStorage.
 */

export interface VaultStorageBackend {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const memoryFallback = new Map<string, string>();

export const capacitorVaultBackend: VaultStorageBackend = {
  async getItem(key: string): Promise<string | null> {
    if (typeof window === "undefined") {
      return memoryFallback.get(key) ?? null;
    }
    try {
      const res = await Preferences.get({ key });
      return res.value ?? memoryFallback.get(key) ?? null;
    } catch {
      return memoryFallback.get(key) ?? null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    memoryFallback.set(key, value);
    if (typeof window === "undefined") {
      return;
    }
    try {
      await Preferences.set({ key, value });
    } catch {
      // keep in-memory copy on native bridge fallback
    }
  },
  async removeItem(key: string): Promise<void> {
    memoryFallback.delete(key);
    if (typeof window === "undefined") {
      return;
    }
    try {
      await Preferences.remove({ key });
    } catch {
      // ignore fallback errors
    }
  },
};

export interface CachedGameStateSnapshot {
  quests: Quest[];
  updatedAt: string | null;
}

export interface CompletionRow {
  id: string;
  user_id?: string;
  quest_id: string;
  day_key: string;
  units: number;
  client_event_id: string;
  completed_at: string;
  updated_at: string;
  cancelled_at: string | null;
}

export interface CachedCompletionsSnapshot {
  rows: CompletionRow[];
  lastSyncAt: string | null;
}

const GAME_STATE_CACHE_PREFIX = "kinetic_vault_game_state_";
const COMPLETIONS_CACHE_PREFIX = "kinetic_vault_completions_";
const COMPLETION_QUEUE_PREFIX = "kinetic_vault_completion_queue_";
const QUEST_MUTATION_QUEUE_PREFIX = "kinetic_vault_quest_queue_";
const MAX_QUEUED_EVENTS = 250;

export async function readCachedGameState(
  userId: string,
  backend: VaultStorageBackend = capacitorVaultBackend,
): Promise<CachedGameStateSnapshot> {
  if (!userId) return { quests: [], updatedAt: null };
  try {
    const raw = await backend.getItem(`${GAME_STATE_CACHE_PREFIX}${userId}`);
    if (!raw) return { quests: [], updatedAt: null };
    const parsed = JSON.parse(raw) as Partial<CachedGameStateSnapshot>;
    return {
      quests: Array.isArray(parsed.quests) ? parsed.quests : [],
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : null,
    };
  } catch {
    return { quests: [], updatedAt: null };
  }
}

export async function writeCachedGameState(
  userId: string,
  snapshot: CachedGameStateSnapshot,
  backend: VaultStorageBackend = capacitorVaultBackend,
): Promise<void> {
  if (!userId) return;
  await backend.setItem(`${GAME_STATE_CACHE_PREFIX}${userId}`, JSON.stringify(snapshot));
}

export async function readCachedCompletions(
  userId: string,
  backend: VaultStorageBackend = capacitorVaultBackend,
): Promise<CachedCompletionsSnapshot> {
  if (!userId) return { rows: [], lastSyncAt: null };
  try {
    const raw = await backend.getItem(`${COMPLETIONS_CACHE_PREFIX}${userId}`);
    if (!raw) return { rows: [], lastSyncAt: null };
    const parsed = JSON.parse(raw) as Partial<CachedCompletionsSnapshot>;
    return {
      rows: Array.isArray(parsed.rows) ? parsed.rows : [],
      lastSyncAt: typeof parsed.lastSyncAt === "string" ? parsed.lastSyncAt : null,
    };
  } catch {
    return { rows: [], lastSyncAt: null };
  }
}

export async function writeCachedCompletions(
  userId: string,
  snapshot: CachedCompletionsSnapshot,
  backend: VaultStorageBackend = capacitorVaultBackend,
): Promise<void> {
  if (!userId) return;
  await backend.setItem(`${COMPLETIONS_CACHE_PREFIX}${userId}`, JSON.stringify(snapshot));
}

export interface PendingCompletionEvent {
  quest_id: string;
  day_key: string;
  units: number;
  client_event_id: string;
  completed_at: string;
  cancelled_at: string | null;
}

export async function readPendingCompletionsQueue(
  userId: string,
  backend: VaultStorageBackend = capacitorVaultBackend,
): Promise<PendingCompletionEvent[]> {
  if (!userId) return [];
  try {
    const raw = await backend.getItem(`${COMPLETION_QUEUE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingCompletionEvent[]) : [];
  } catch {
    return [];
  }
}

export async function writePendingCompletionsQueue(
  userId: string,
  queue: PendingCompletionEvent[],
  backend: VaultStorageBackend = capacitorVaultBackend,
): Promise<void> {
  if (!userId) return;
  const key = `${COMPLETION_QUEUE_PREFIX}${userId}`;
  if (queue.length === 0) {
    await backend.removeItem(key);
  } else {
    await backend.setItem(key, JSON.stringify(queue.slice(-MAX_QUEUED_EVENTS)));
  }
}

export async function readOfflineQuestVaultRaw(
  userId: string,
  backend: VaultStorageBackend = capacitorVaultBackend,
): Promise<string | null> {
  if (!userId) return null;
  try {
    return await backend.getItem(`${QUEST_MUTATION_QUEUE_PREFIX}${userId}`);
  } catch {
    return null;
  }
}

export async function writeOfflineQuestVaultRaw(
  userId: string,
  serialized: string | null,
  backend: VaultStorageBackend = capacitorVaultBackend,
): Promise<void> {
  if (!userId) return;
  const key = `${QUEST_MUTATION_QUEUE_PREFIX}${userId}`;
  if (!serialized) {
    await backend.removeItem(key);
  } else {
    await backend.setItem(key, serialized);
  }
}

export async function clearUserVaultCache(
  userId: string,
  backend: VaultStorageBackend = capacitorVaultBackend,
): Promise<void> {
  if (!userId) return;
  await Promise.all([
    backend.removeItem(`${GAME_STATE_CACHE_PREFIX}${userId}`),
    backend.removeItem(`${COMPLETIONS_CACHE_PREFIX}${userId}`),
    backend.removeItem(`${COMPLETION_QUEUE_PREFIX}${userId}`),
    backend.removeItem(`${QUEST_MUTATION_QUEUE_PREFIX}${userId}`),
  ]);
}

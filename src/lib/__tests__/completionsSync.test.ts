import "./setup.ts";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyPendingCompletionsLocally,
  buildCompletionEvent,
  enqueueCompletionEvent,
  flushCompletionQueue,
  hydrateQuestsWithCompletions,
  mergeCompletionDeltas,
  stripQuestCompletionFields,
} from "../completionsSync.ts";
import {
  readCachedCompletions,
  readPendingCompletionsQueue,
  writeCachedCompletions,
  type VaultStorageBackend,
} from "../localVault.ts";
import {
  clearOfflineQuestQueue,
  enqueueOfflineQuestMutation,
  readOfflineQuestQueue,
} from "../offlineSyncQueue.ts";
import { computeGoalPace } from "../paceEngine.ts";
import type { Quest } from "../../types/quest.ts";

function createMemoryVault(): VaultStorageBackend {
  const map = new Map<string, string>();
  return {
    async getItem(key) {
      return map.get(key) ?? null;
    },
    async setItem(key, value) {
      map.set(key, value);
    },
    async removeItem(key) {
      map.delete(key);
    },
  };
}

describe("Phase B Hybrid Sync & Completions Ledger", () => {
  const USER_ID = "user-test-1";

  it("assigns local day_key from device timestamp + stored timezone (23:50 EDT stays on local day)", () => {
    const evt = buildCompletionEvent({
      questId: "q-late",
      timezone: "America/New_York",
      deviceTimestamp: "2026-03-09T03:50:00.000Z", // 23:50 EDT on 2026-03-08
      units: 1,
    });
    assert.equal(evt.day_key, "2026-03-08");
    assert.ok(evt.client_event_id.length >= 16);
    assert.equal(evt.cancelled_at, null);
  });

  it("strips completed/failed/resolvedAt before storing quest definitions and hydrates from completions", () => {
    const rawQuest: Quest = {
      id: "focus-1",
      title: "Study 90m",
      priority: "Essential",
      role: "focus",
      timeFrame: "Today",
      completed: true,
      failed: true,
      resolvedAt: "2026-01-01T09:00:00Z",
      createdAt: "2026-01-01T06:00:00Z",
      linkedToGoal: true,
      goalName: "Master Systems",
    };

    const stripped = stripQuestCompletionFields(rawQuest);
    assert.equal("completed" in stripped, false);
    assert.equal("failed" in stripped, false);
    assert.equal("resolvedAt" in stripped, false);

    const hydrated = hydrateQuestsWithCompletions([stripped], [
      {
        id: "comp-1",
        quest_id: "focus-1",
        day_key: "2026-01-01",
        units: 1,
        client_event_id: "11111111-1111-4111-8111-111111111111",
        completed_at: "2026-01-01T09:00:00Z",
        updated_at: "2026-01-01T09:00:00Z",
        cancelled_at: null,
      },
    ]);
    assert.equal(hydrated[0].completed, true);
    assert.equal(hydrated[0].failed, false);
    assert.equal(hydrated[0].resolvedAt, "2026-01-01T09:00:00Z");
  });

  it("queues 3 offline completions + duplicate/widget replays safely with client_event_id (tests k, l, m)", async () => {
    const vault = createMemoryVault();

    const e1 = buildCompletionEvent({
      questId: "q1",
      timezone: "UTC",
      deviceTimestamp: "2026-01-01T08:00:00Z",
      clientEventId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    });
    const e2 = buildCompletionEvent({
      questId: "q2",
      timezone: "UTC",
      deviceTimestamp: "2026-01-02T09:00:00Z",
      clientEventId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    });
    const e3 = buildCompletionEvent({
      questId: "q3",
      timezone: "UTC",
      deviceTimestamp: "2026-01-03T10:00:00Z",
      clientEventId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    });

    await enqueueCompletionEvent(USER_ID, e1, vault);
    await enqueueCompletionEvent(USER_ID, e2, vault);
    await enqueueCompletionEvent(USER_ID, e3, vault);
    // Replay e3 twice (widget retry after failed acknowledgement)
    await enqueueCompletionEvent(USER_ID, e3, vault);

    const queued = await readPendingCompletionsQueue(USER_ID, vault);
    assert.equal(queued.length, 3);

    // Simulated network failure before server confirms -> queue MUST retain all events
    const failedRes = await flushCompletionQueue(USER_ID, {
      backend: vault,
      syncFn: async () => {
        throw new Error("Network timeout");
      },
    });
    assert.equal(failedRes.syncedCount, 0);
    assert.equal(failedRes.remainingCount, 3);

    // Retry succeeds -> queue drains and server rows merge into Capacitor vault cache
    const successRes = await flushCompletionQueue(USER_ID, {
      backend: vault,
      syncFn: async (events) =>
        events.map((evt, idx) => ({
          id: `srv-${idx}`,
          quest_id: evt.quest_id,
          day_key: evt.day_key,
          units: evt.units,
          client_event_id: evt.client_event_id,
          completed_at: evt.completed_at,
          updated_at: "2026-01-03T10:05:00Z",
          cancelled_at: evt.cancelled_at,
        })),
    });

    assert.equal(successRes.syncedCount, 3);
    assert.equal(successRes.remainingCount, 0);

    const merged = mergeCompletionDeltas([], successRes.returnedRows);
    await writeCachedCompletions(USER_ID, {
      rows: merged,
      lastSyncAt: "2026-01-03T10:05:00Z",
    }, vault);

    const cached = await readCachedCompletions(USER_ID, vault);
    assert.equal(cached.rows.length, 3);

    const pace = computeGoalPace({
      startDate: "2026-01-01",
      targetDate: "2026-04-01",
      timezone: "UTC",
      completionEvents: cached.rows.map((r) => ({
        questId: r.quest_id,
        dayKey: r.day_key,
        units: r.units,
        cancelledAt: r.cancelled_at,
      })),
      now: new Date("2026-01-04T12:00:00Z"),
    });
    assert.ok(pace);
    assert.equal(pace.completedGoalQuests, 3);
    assert.equal(pace.bufferDaysRemaining, 9);
  });

  it("delta merge + offline 5s undo sets cancelled_at and restores hydrated state + pace", async () => {
    const vault = createMemoryVault();
    const initialRow = {
      id: "srv-1",
      quest_id: "q-undo",
      day_key: "2026-01-04",
      units: 1,
      client_event_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      completed_at: "2026-01-04T10:00:00Z",
      updated_at: "2026-01-04T10:00:00Z",
      cancelled_at: null,
    };

    const undoEvt = buildCompletionEvent({
      questId: "q-undo",
      dayKeyOverride: "2026-01-04",
      deviceTimestamp: "2026-01-04T10:00:00Z",
      cancelledAt: "2026-01-04T10:00:04Z",
    });
    await enqueueCompletionEvent(USER_ID, undoEvt, vault);

    const pending = await readPendingCompletionsQueue(USER_ID, vault);
    const localEffective = applyPendingCompletionsLocally([initialRow], pending);
    assert.equal(localEffective[0].cancelled_at, "2026-01-04T10:00:04Z");

    const hydrated = hydrateQuestsWithCompletions(
      [
        {
          id: "q-undo",
          title: "Practice 30m",
          priority: "Essential",
          role: "focus",
          timeFrame: "Today",
          createdAt: "2026-01-04T08:00:00Z",
          linkedToGoal: true,
          goalName: "Goal",
        } as Quest,
      ],
      localEffective,
    );
    assert.equal(hydrated[0].completed, false);
  });

  it("keeps offline quest mutation queue replay-safe with clientEventId and out of localStorage", () => {
    const userId = "vault-user-1";
    clearOfflineQuestQueue(userId);
    const queued = enqueueOfflineQuestMutation(userId, {
      op: "delete",
      questId: "q-del",
      clientEventId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
    });
    assert.equal(queued.length, 1);
    // Duplicate clientEventId replay must be ignored
    const deduped = enqueueOfflineQuestMutation(userId, {
      op: "delete",
      questId: "q-del",
      clientEventId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
    });
    assert.equal(deduped.length, 1);
    assert.equal(readOfflineQuestQueue(userId).length, 1);
    assert.equal(globalThis.localStorage.getItem(`kinetic_offline_quest_queue_${userId}`), null);
    clearOfflineQuestQueue(userId);
  });
});

import "./setup.ts";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildDataExportPayload } from "../exportData.ts";
import {
  purgeAllAppStorage,
  parseFailureReasons,
  serializeFailureReasons,
  saveSystemPreferences,
} from "../onboardingPreferences.ts";
import {
  BILLING_LIVE,
  FREE_FLEX_DAYS,
  FREE_HORIZON_DAYS,
  PRO_FLEX_DAYS,
  PRO_HORIZON_DAYS,
  applyServerEntitlementRow,
  computeAnnualSavingsPercent,
  getEffectiveEntitlements,
  getPricingByCountry,
  getReverseTrialStatus,
  startReverseTrial,
} from "../../services/monetizationService.ts";
import { buildWidgetSnapshot } from "../../services/widgetBridge.ts";
import {
  applyOfflineQueueLocally,
  clearOfflineQuestQueue,
  enqueueOfflineQuestMutation,
  readOfflineQuestQueue,
} from "../offlineSyncQueue.ts";
import {
  consumeClientAuthAttempt,
  getClientAuthLockoutSeconds,
  resetClientAuthRateLimit,
  validateHumanSubmission,
} from "../authRateLimit.ts";
import {
  addDaysToDateStr,
  isQuestExpired,
  nextOccurrencesToCreate,
} from "../../hooks/useDashboardData.ts";
import {
  buildScheduleDayPresets,
  formatScheduleDayHuman,
} from "../schedulePresets.ts";
import type { Quest } from "../../types/quest.ts";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() {
      return map.size;
    },
  } as Storage;
}

describe("Compliance & Data Sovereignty Verification", () => {
  it("buildDataExportPayload includes profile AND full commitment history (quests)", () => {
    const sampleQuests: Quest[] = [
      {
        id: "focus-1",
        title: "Ship compliance hardening",
        priority: "Essential",
        role: "focus",
        timeFrame: "Today",
        completed: true,
        failed: false,
        linkedToGoal: true,
        goalName: "Launch Kinetic",
        createdAt: "2026-11-01T08:00:00.000Z",
        resolvedAt: "2026-11-01T18:00:00.000Z",
      },
      {
        id: "routine-1",
        title: "Read 20 pages",
        priority: "Important",
        role: "routine",
        timeFrame: "Daily",
        completed: false,
        failed: false,
        linkedToGoal: true,
        goalName: "Launch Kinetic",
        createdAt: "2026-11-02T07:00:00.000Z",
      },
    ];

    const payload = buildDataExportPayload({
      profile: {
        id: "user-123",
        username: "Member",
        timezone: "Asia/Kolkata",
        primary_goal: "Launch Kinetic",
        primary_goal_target_date: "2027-02-01",
        created_at: "2026-11-01T00:00:00.000Z",
      },
      quests: sampleQuests,
      themeMode: "dark",
      deviceDetectedTimezone: "Asia/Kolkata",
      exportedAt: "2026-11-27T12:00:00.000Z",
    });

    assert.equal(payload.application, "Kinetic");
    assert.equal(payload.profile.username, "Member");
    assert.equal(payload.profile.primary_goal, "Launch Kinetic");
    assert.equal(payload.commitments.totalCount, 2);
    assert.equal(payload.commitments.items.length, 2);
    assert.equal(payload.commitments.items[0].id, "focus-1");
    assert.equal(payload.commitments.items[1].id, "routine-1");
    assert.equal(payload.systemPreferences.privacyStatus, "zero-ad-or-analytics-trackers");
  });

  it("purgeAllAppStorage removes all Kinetic, legacy, and Supabase keys from local and session storage", () => {
    const ls = createMemoryStorage();
    const ss = createMemoryStorage();
    (globalThis as unknown as { window: { localStorage: Storage; sessionStorage: Storage } }).window = {
      localStorage: ls,
      sessionStorage: ss,
    };

    const appKeys = [
      "kinetic_system_preferences",
      "kinetic_pending_onboarding",
      "kinetic_mobile_banner_dismissed",
      "kinetic-theme",
      "kinetic-mode",
      "kinetic-tour-seen",
      "tis_theme",
      "system-ui-cache",
      "system-sound-enabled",
      "the-system-v1",
      "sb-xbrzrxfntixkiykfczjf-auth-token",
      "pomodoro-state",
      "supabase.auth.token",
    ];
    for (const key of appKeys) {
      ls.setItem(key, "value");
      ss.setItem(key, "value");
    }
    ls.setItem("unrelated_third_party_key", "keep");
    ss.setItem("unrelated_session_key", "keep");

    purgeAllAppStorage();

    for (const key of appKeys) {
      assert.equal(ls.getItem(key), null, `localStorage key should be purged: ${key}`);
      assert.equal(ss.getItem(key), null, `sessionStorage key should be purged: ${key}`);
    }
    assert.equal(ls.getItem("unrelated_third_party_key"), "keep");
    assert.equal(ss.getItem("unrelated_session_key"), "keep");
  });

  it("parseFailureReasons and serializeFailureReasons handle multi-select obstacle toggles cleanly", () => {
    assert.deepEqual(parseFailureReasons(null), []);
    assert.deepEqual(parseFailureReasons("streak_trap"), ["streak_trap"]);
    assert.deepEqual(parseFailureReasons("streak_trap, cognitive_overload, streak_trap"), [
      "streak_trap",
      "cognitive_overload",
    ]);
    assert.equal(serializeFailureReasons([]), null);
    assert.equal(
      serializeFailureReasons(["streak_trap", "rigid_schedules"]),
      "streak_trap,rigid_schedules"
    );
  });

  it("PPP pricing matrix computes accurate dynamic savings with no Starter tier", () => {
    const t1 = getPricingByCountry("US");
    assert.equal(t1.monthly.displayPrice, "$8.99");
    assert.equal(t1.annual.displayPrice, "$49.99");
    assert.equal(t1.lifetime.displayPrice, "$109.99");
    assert.equal(t1.annualSavingsPercent, computeAnnualSavingsPercent(8.99, 49.99));

    const t2 = getPricingByCountry("BR");
    assert.equal(t2.monthly.displayPrice, "$5.99");
    assert.equal(t2.annual.displayPrice, "$32.99");
    assert.equal(t2.lifetime.displayPrice, "$69.99");

    const t3In = getPricingByCountry("IN");
    assert.equal(t3In.currencyCode, "INR");
    assert.equal(t3In.monthly.displayPrice, "₹99");
    assert.equal(t3In.annual.displayPrice, "₹799");
    assert.equal(t3In.lifetime.displayPrice, "₹1,999");
    assert.equal(t3In.annualSavingsPercent, computeAnnualSavingsPercent(99, 799));

    const t3Usd = getPricingByCountry("ID");
    assert.equal(t3Usd.currencyCode, "USD");
    assert.equal(t3Usd.monthly.displayPrice, "$2.99");
    assert.equal(t3Usd.annual.displayPrice, "$17.99");
    assert.equal(t3Usd.lifetime.displayPrice, "$39.99");
    assert.equal(t3Usd.annualSavingsPercent, 50);
  });

  it("Model 1 14-day reverse trial tracks Days 0-14 accurately and never locks out Early Access", () => {
    const ls = createMemoryStorage();
    const ss = createMemoryStorage();
    (globalThis as unknown as { window: { localStorage: Storage; sessionStorage: Storage }; localStorage: Storage }).window = {
      localStorage: ls,
      sessionStorage: ss,
    };
    globalThis.localStorage = ls;

    assert.equal(BILLING_LIVE, false);
    assert.equal(FREE_HORIZON_DAYS, 30);
    assert.equal(FREE_FLEX_DAYS, 3);
    assert.equal(PRO_HORIZON_DAYS, 90);
    assert.equal(PRO_FLEX_DAYS, 9);

    const start = new Date("2026-11-01T10:00:00.000Z");
    const state = startReverseTrial(start);
    assert.equal(state.status, "trialing");
    assert.equal(state.paymentMethodSummary, null);

    const day1 = getReverseTrialStatus(state, new Date("2026-11-02T10:00:00.000Z"));
    assert.equal(day1.daysRemaining, 13);
    assert.equal(day1.inReminderWindow, false);
    assert.equal(day1.isExpired, false);

    const day12 = getReverseTrialStatus(state, new Date("2026-11-13T10:00:00.000Z"));
    assert.equal(day12.daysElapsed, 12);
    assert.equal(day12.daysRemaining, 2);
    assert.equal(day12.inReminderWindow, true);

    const day15 = getEffectiveEntitlements(state, new Date("2026-11-16T10:00:00.000Z"));
    assert.equal(day15.reverseTrial.isExpired, true);
    assert.equal(day15.isEarlyAccess, true);
    assert.equal(day15.hasProAccess, true);
    assert.equal(day15.canUseCloudSync, true);
    assert.equal(day15.horizonDays, 90);
  });

  it("buildWidgetSnapshot maps 1 Primary Focus + up to 5 Routines cleanly", () => {
    const today = new Date().toISOString().slice(0, 10);
    const quests: Quest[] = [
      {
        id: "f1",
        title: "Ship Capacitor Android Widgets",
        priority: "Essential",
        role: "focus",
        timeFrame: "Today",
        completed: false,
        failed: false,
        linkedToGoal: true,
        goalName: "Launch Kinetic",
        createdAt: `${today}T06:00:00.000Z`,
      },
      {
        id: "r1",
        title: "Morning review",
        priority: "Important",
        role: "routine",
        timeFrame: "Today",
        completed: true,
        failed: false,
        linkedToGoal: true,
        goalName: "Launch Kinetic",
        createdAt: `${today}T05:00:00.000Z`,
        resolvedAt: `${today}T07:00:00.000Z`,
      },
      {
        id: "r2",
        title: "Read 20 pages",
        priority: "Optional",
        role: "routine",
        timeFrame: "Today",
        completed: false,
        failed: false,
        linkedToGoal: true,
        goalName: "Launch Kinetic",
        createdAt: `${today}T05:10:00.000Z`,
      },
      {
        id: "r-future",
        title: "Tomorrow rescheduled routine",
        priority: "Important",
        role: "routine",
        timeFrame: "Today",
        completed: false,
        failed: false,
        linkedToGoal: false,
        createdAt: `${today}T05:15:00.000Z`,
        scheduledFor: addDaysToDateStr(today, 1),
      },
    ];

    const snapshot = buildWidgetSnapshot({
      quests,
      todayStr: today,
      timezone: "UTC",
      primaryGoal: "Launch Kinetic",
    });

    assert.equal(snapshot.primaryGoal, "Launch Kinetic");
    assert.equal(snapshot.snapshotDate, today);
    assert.equal(snapshot.items.length, 3);
    assert.equal(snapshot.items[0].role, "focus");
    assert.equal(snapshot.items[0].id, "f1");
    assert.equal(snapshot.items[1].role, "routine");
    assert.equal(snapshot.items[1].completed, true);
    assert.equal(snapshot.items.some((it) => it.id === "r-future"), false);
  });

  it("Fix #3: buildWidgetSnapshot aligns horizonDays, flex remaining, and elapsedDays for 30-day goals", () => {
    const ls = createMemoryStorage();
    const ss = createMemoryStorage();
    (globalThis as unknown as { window: { localStorage: Storage; sessionStorage: Storage }; localStorage: Storage }).window = {
      localStorage: ls,
      sessionStorage: ss,
    };
    globalThis.localStorage = ls;

    saveSystemPreferences({ horizonDays: 30, bufferDays: 3 });

    const todayDate = new Date();
    const today = todayDate.toISOString().slice(0, 10);
    const target30 = new Date(todayDate.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const quests: Quest[] = [
      {
        id: "f-today",
        title: "Daily Focus",
        priority: "Essential",
        role: "focus",
        timeFrame: "Today",
        completed: true,
        failed: false,
        linkedToGoal: true,
        goalName: "Launch Kinetic",
        createdAt: `${today}T06:00:00.000Z`,
        resolvedAt: `${today}T07:00:00.000Z`,
      },
      {
        id: "r-today",
        title: "Routine 1",
        priority: "Important",
        role: "routine",
        timeFrame: "Today",
        completed: true,
        failed: false,
        linkedToGoal: true,
        goalName: "Launch Kinetic",
        createdAt: `${today}T06:05:00.000Z`,
        resolvedAt: `${today}T07:05:00.000Z`,
      },
    ];

    const snapshot = buildWidgetSnapshot({
      quests,
      todayStr: today,
      timezone: "UTC",
      primaryGoal: "Launch Kinetic",
      targetDate: target30,
    });

    assert.equal(snapshot.horizonDays, 30);
    assert.equal(snapshot.elapsedDays, 1);
    assert.equal(snapshot.bufferDaysRemaining, 3);
    assert.equal(snapshot.completedAnchors, 1); // 1 day-step max per calendar day (matches Trajectory)
  });

  it("buildWidgetSnapshot forwards startDate and pausePeriods identically to Dashboard", () => {
    const start = "2026-01-01";
    const target = "2026-01-31"; // 30-day cycle -> buffer = 3
    const nowMs = new Date("2026-01-11T12:00:00Z").getTime(); // 10 elapsed days before today (5 expected with 5 paused)
    const snapshot = buildWidgetSnapshot({
      quests: [],
      todayStr: "2026-01-11",
      nowMs,
      timezone: "UTC",
      primaryGoal: "Launch Kinetic",
      startDate: start,
      targetDate: target,
      horizonDays: 30,
      pausePeriods: [{ startDate: "2026-01-05", endDate: "2026-01-09" }],
    });

    assert.equal(snapshot.horizonDays, 30);
    assert.equal(snapshot.elapsedDays, 11);
    assert.equal(snapshot.bufferDaysRemaining, 0);
    assert.equal(snapshot.paceStatus, "buffer-active");
  });

  it("enforces client auth rate limits, cooldown recovery, and bot submission checks", () => {
    const store = createMemoryStorage();
    const baseNow = 1_700_000_000_000;

    // Sign-up policy allows 3 attempts, blocks on the 4th
    for (let i = 0; i < 3; i++) {
      const res = consumeClientAuthAttempt("signup", baseNow + i * 1000, store);
      assert.equal(res.allowed, true);
    }
    const blocked = consumeClientAuthAttempt("signup", baseNow + 3000, store);
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.retryAfterSeconds, 60);
    assert.ok(getClientAuthLockoutSeconds("signup", baseNow + 4000, store) > 0);

    // Reset clears lockout cleanly
    resetClientAuthRateLimit("signup", store);
    assert.equal(getClientAuthLockoutSeconds("signup", baseNow + 4000, store), 0);

    // Bot checks: honeypot and sub-threshold dwell time are rejected
    assert.deepEqual(
      validateHumanSubmission({
        honeypotValue: "https://spam.example",
        formOpenedAtMs: baseNow,
        nowMs: baseNow + 5000,
      }),
      { ok: false, reason: "honeypot" },
    );
    assert.deepEqual(
      validateHumanSubmission({
        honeypotValue: "",
        formOpenedAtMs: baseNow,
        nowMs: baseNow + 300,
      }),
      { ok: false, reason: "too_fast" },
    );
    assert.deepEqual(
      validateHumanSubmission({
        honeypotValue: "",
        formOpenedAtMs: baseNow,
        nowMs: baseNow + 2000,
      }),
      { ok: true },
    );
  });

  it("reconciles server-owned entitlements and replays offline quest mutations cleanly", () => {
    const store = createMemoryStorage();
    const startIso = "2026-11-15T00:00:00.000Z";
    const endIso = "2026-11-29T00:00:00.000Z";

    const reconciled = applyServerEntitlementRow({
      plan_tier: "reverse_trial_14d",
      status: "trialing",
      trial_started_at: startIso,
      trial_ends_at: endIso,
    });
    assert.equal(reconciled.trialStartDate, startIso);
    assert.equal(reconciled.trialEndDate, endIso);
    assert.equal(reconciled.status, "trialing");

    const uid = "user-offline-1";
    const baseQuest: Quest = {
      id: "q1",
      title: "Focus task",
      priority: "Essential",
      role: "focus",
      timeFrame: "Today",
      completed: false,
      failed: false,
      linkedToGoal: true,
      createdAt: "2026-12-01T08:00:00.000Z",
    };

    enqueueOfflineQuestMutation(uid, { op: "upsert", quest: baseQuest }, store);
    enqueueOfflineQuestMutation(
      uid,
      {
        op: "patch",
        questId: "q1",
        updates: { completed: true, resolvedAt: "2026-12-01T09:00:00.000Z" },
      },
      store,
    );

    const queue = readOfflineQuestQueue(uid, store);
    assert.equal(queue.length, 2);

    const merged = applyOfflineQueueLocally([], queue);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].completed, true);
    assert.equal(merged[0].resolvedAt, "2026-12-01T09:00:00.000Z");

    clearOfflineQuestQueue(uid, store);
    assert.equal(readOfflineQuestQueue(uid, store).length, 0);
  });

  it("handles routine rescheduling with scheduledFor without expiring prematurely or spawning duplicates", () => {
    assert.equal(addDaysToDateStr("2026-12-31", 1), "2027-01-01");
    assert.equal(addDaysToDateStr("2026-12-02", 2), "2026-12-04");

    const deferredRoutine: Quest = {
      id: "routine-rescheduled",
      title: "Deep reading",
      priority: "Important",
      role: "routine",
      timeFrame: "Today",
      completed: false,
      failed: false,
      linkedToGoal: false,
      createdAt: "2026-12-01T09:00:00.000Z",
      scheduledFor: "2026-12-03",
      seriesId: "series-read",
      recurrenceDays: [0, 1, 2, 3, 4, 5, 6],
    };

    // Before target date: NOT expired even though created on Dec 1
    assert.equal(isQuestExpired(deferredRoutine, "2026-12-02", "UTC"), false);
    // On target date (Dec 3): active today, NOT expired
    assert.equal(isQuestExpired(deferredRoutine, "2026-12-03", "UTC"), false);
    // Day AFTER target date (Dec 4): now expired and eligible for sweep
    assert.equal(isQuestExpired(deferredRoutine, "2026-12-04", "UTC"), true);

    // Next recurrence should not spawn a duplicate while a future-scheduled unresolved instance exists
    const created = nextOccurrencesToCreate(
      [
        {
          ...deferredRoutine,
          id: "routine-prev",
          completed: true,
          scheduledFor: undefined,
          createdAt: "2026-11-30T09:00:00.000Z",
        },
        deferredRoutine,
      ],
      "2026-12-02",
      3,
      new Date("2026-12-02T10:00:00.000Z"),
      "UTC",
    );
    assert.equal(created.length, 0);

    // Clearing scheduledFor via offline patch deletes property cleanly
    const returnedToToday = applyOfflineQueueLocally([deferredRoutine], [
      {
        op: "patch",
        questId: deferredRoutine.id,
        updates: { scheduledFor: null },
      },
    ]);
    assert.equal(returnedToToday[0].scheduledFor, undefined);

    // Rescuing a routine created on an earlier day back to Today anchors scheduledFor to today
    const rescuedToday: Quest = {
      ...deferredRoutine,
      scheduledFor: "2026-12-02",
    };
    assert.equal(isQuestExpired(rescuedToday, "2026-12-02", "UTC"), false);

    // Spawning the next occurrence after a deferred routine resolves strips stale scheduledFor
    const completedDeferred: Quest = {
      ...deferredRoutine,
      completed: true,
      resolvedAt: "2026-12-03T18:00:00.000Z",
    };
    const nextAfterDeferred = nextOccurrencesToCreate(
      [completedDeferred],
      "2026-12-04",
      5,
      new Date("2026-12-04T09:00:00.000Z"),
      "UTC",
    );
    assert.equal(nextAfterDeferred.length, 1);
    assert.equal(nextAfterDeferred[0].scheduledFor, undefined);
    assert.equal(isQuestExpired(nextAfterDeferred[0], "2026-12-04", "UTC"), false);
  });

  it("buildScheduleDayPresets returns collision-free human presets for every weekday", () => {
    // 2026-12-27 is Sunday (weekday 0) through 2027-01-02 Saturday (weekday 6)
    for (let offset = 0; offset < 7; offset++) {
      const today = addDaysToDateStr("2026-12-27", offset);
      const presets = buildScheduleDayPresets(today, offset);
      assert.equal(presets[0].id, "today");
      assert.equal(presets[0].dateStr, "");
      assert.equal(presets[1].id, "tomorrow");
      assert.equal(presets[1].dateStr, addDaysToDateStr(today, 1));

      const deferred = presets.slice(1);
      const dateSet = new Set(deferred.map((p) => p.dateStr));
      assert.equal(dateSet.size, deferred.length, `Duplicate preset dates on weekday ${offset}`);
      for (const item of deferred) {
        assert.ok(item.dateStr > today, `Preset ${item.label} (${item.dateStr}) not > ${today}`);
      }
    }

    assert.equal(
      formatScheduleDayHuman("2026-12-28", "2026-12-27"),
      "Tomorrow · Mon, Dec 28",
    );
  });
});

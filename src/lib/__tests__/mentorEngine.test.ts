import "./setup.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { deriveGuidance, deriveGuideFeed } from "../guidance";
import { deriveInsights } from "../insights";
import { computeRebalanceProposal } from "../rebalance";
import { computeGuideSummary, reconstructGuideEvidence } from "../guideEvidence";
import {
  addIgnoredStretch,
  clearGuideFeedback,
  dismissGuideInsight,
  evaluateGuideExperiments,
  getActiveDismissalFilters,
  isInsightDismissed,
  readGuideFeedback,
  resolveGuideExperiment,
  restoreGuideInsight,
  startGuideExperiment,
} from "../guideFeedback";
import {
  buildGuideSignalKey,
  clearNavSignals,
  isGuideSignalUnseen,
  markGuideSignalSeen,
} from "../navSignals";
import { hydrateQuestsWithCompletions, stripQuestCompletionFields } from "../completionsSync";
import { applyOfflineQueueLocally } from "../offlineSyncQueue";
import type { CompletionRow } from "../localVault";
import type { Quest } from "@/types/quest";

function makeQuest(overrides: Partial<Quest> & { id: string; title: string }): Quest {
  return {
    priority: "Essential",
    role: "routine",
    timeFrame: "Today",
    linkedToGoal: true,
    completed: false,
    failed: false,
    createdAt: "2026-11-20T08:00:00.000Z",
    ...overrides,
  };
}

function makeCompletion(
  questId: string,
  dayKey: string,
  completedAtIso?: string,
  cancelledAt: string | null = null,
): CompletionRow {
  const ts = completedAtIso ?? `${dayKey}T10:00:00.000Z`;
  return {
    id: `comp-${questId}-${dayKey}`,
    quest_id: questId,
    day_key: dayKey,
    units: 1,
    client_event_id: `evt-${questId}-${dayKey}`,
    completed_at: ts,
    updated_at: ts,
    cancelled_at: cancelledAt,
  };
}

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

test("Enhanced Guide Engine Userbase Coverage & Restraint", async (t) => {
  await t.test("Day 1-3 Cold Start user receives warm, jargon-free starter orientation with zero rigid commands", () => {
    const quests: Quest[] = [
      makeQuest({ id: "q1", title: "Ship MVP", role: "focus" }),
      makeQuest({ id: "q2", title: "90m distraction-free build", role: "routine" }),
      makeQuest({ id: "q3", title: "Ship one clean commit", role: "routine" }),
    ];
    const guidance = deriveGuidance(quests, "Asia/Kolkata");
    assert.ok(guidance.some((g) => g.id === "early-baseline"));
    const baseline = guidance.find((g) => g.id === "early-baseline")!;
    assert.match(baseline.text, /main focus/i);
    assert.ok(baseline.caveat && baseline.caveat.length > 10);
    assert.doesNotMatch(baseline.text, /\bquests?\b/i);
    assert.doesNotMatch(baseline.nextStep ?? "", /\b(before smaller routines|active-recall)\b/i);

    // Cold-start user gets zero premature statistical insights
    assert.equal(deriveInsights(quests, { timezone: "Asia/Kolkata" }).length, 0);
  });

  await t.test("Quiet restraint: steady high-performing user is NOT spammed with obvious scorecard echoes", () => {
    const dates = [
      "2026-11-16T09:00:00.000Z",
      "2026-11-16T10:00:00.000Z",
      "2026-11-17T09:00:00.000Z",
      "2026-11-17T10:00:00.000Z",
      "2026-11-18T09:00:00.000Z",
      "2026-11-18T10:00:00.000Z",
      "2026-11-23T09:00:00.000Z",
      "2026-11-24T09:00:00.000Z",
    ];
    const quests: Quest[] = dates.map((d, i) =>
      makeQuest({
        id: `c${i}`,
        title: i % 4 === 0 ? "Core Focus" : "Morning Routine",
        role: i % 4 === 0 ? "focus" : "routine",
        completed: true,
        createdAt: d,
        resolvedAt: d,
        goalName: "Master Systems",
      }),
    );
    const nowMs = new Date("2026-11-25T12:00:00.000Z").getTime();
    const guidance = deriveGuidance(quests, "UTC", {
      primaryGoal: "Master Systems",
      targetDate: "2027-02-15",
      nowMs,
    });
    const insights = deriveInsights(quests, {
      timezone: "UTC",
      todayStr: "2026-11-25",
      primaryGoal: "Master Systems",
      targetDate: "2027-02-15",
      nowMs,
    });

    // Removed obvious scorecarding / n=2 coincidence rules stay completely absent
    assert.equal(insights.some((i) => i.id === "follow-through"), false);
    assert.equal(insights.some((i) => i.id === "cadence-stability"), false);
    assert.equal(guidance.some((g) => g.id === "peak-execution-day"), false);
    assert.equal(guidance.some((g) => g.id === "buffer-margin"), false);
    assert.equal(guidance.some((g) => g.id === "priority-completion-pattern"), false);
  });

  await t.test("Routine-heavy / Focus-avoidant user triggers focus-routine-gap, focus-balance, and unified deduplication", () => {
    const quests: Quest[] = [
      makeQuest({ id: "f1", title: "Focus 1", role: "focus", failed: true }),
      makeQuest({ id: "f2", title: "Focus 2", role: "focus", failed: true }),
      makeQuest({ id: "f3", title: "Focus 3", role: "focus", failed: true }),
      makeQuest({ id: "r1", title: "Routine 1", role: "routine", completed: true }),
      makeQuest({ id: "r2", title: "Routine 2", role: "routine", completed: true }),
      makeQuest({ id: "r3", title: "Routine 3", role: "routine", completed: true }),
      makeQuest({ id: "r4", title: "Routine 4", role: "routine", completed: true }),
    ];

    const guidance = deriveGuidance(quests, "UTC");
    const insights = deriveInsights(quests);
    const feed = deriveGuideFeed(quests, "UTC");

    assert.ok(guidance.some((g) => g.id === "focus-routine-gap"));
    assert.ok(insights.some((i) => i.id === "focus-balance"));
    // Unified feed collapses focus-balance + focus-routine-gap into one card
    const focusCards = feed.all.filter(
      (x) => x.id === "focus-balance" || x.id === "focus-routine-gap",
    );
    assert.equal(focusCards.length, 1);
    assert.equal(focusCards[0].id, "focus-balance");
  });

  await t.test("Daily onboarding routine [0..6] missing on Sunday produces a trim rebalance proposal", () => {
    const dailyDays = [0, 1, 2, 3, 4, 5, 6];
    const quests: Quest[] = [
      makeQuest({
        id: "d1",
        title: "Daily Study",
        seriesId: "s-daily",
        recurrenceDays: dailyDays,
        completed: true,
        createdAt: "2026-11-16T09:00:00.000Z",
        resolvedAt: "2026-11-16T09:00:00.000Z",
      }),
      makeQuest({
        id: "d2",
        title: "Daily Study",
        seriesId: "s-daily",
        recurrenceDays: dailyDays,
        completed: true,
        createdAt: "2026-11-17T09:00:00.000Z",
        resolvedAt: "2026-11-17T09:00:00.000Z",
      }),
      makeQuest({
        id: "d3",
        title: "Daily Study",
        seriesId: "s-daily",
        recurrenceDays: dailyDays,
        failed: true,
        createdAt: "2026-11-15T09:00:00.000Z",
        resolvedAt: "2026-11-15T09:00:00.000Z",
      }),
      makeQuest({
        id: "d4",
        title: "Daily Study",
        seriesId: "s-daily",
        recurrenceDays: dailyDays,
        failed: true,
        createdAt: "2026-11-22T09:00:00.000Z",
        resolvedAt: "2026-11-22T09:00:00.000Z",
      }),
    ];

    const proposal = computeRebalanceProposal(quests, "UTC");
    assert.ok(proposal !== null);
    assert.equal(proposal.actionMode, "trim");
    assert.equal(proposal.fromDayLabel, "Sun");
    assert.equal(proposal.isEarlyClue, true);
    assert.equal(proposal.confidence, "early");
  });

  await t.test("Returning stalled user after >= 3 inactive days receives reentry-cadence with stretchRange", () => {
    const quests: Quest[] = [
      makeQuest({
        id: "old1",
        title: "Prior Task",
        completed: true,
        createdAt: "2026-11-10T10:00:00.000Z",
        resolvedAt: "2026-11-10T10:00:00.000Z",
      }),
    ];
    const nowMs = new Date("2026-11-15T10:00:00.000Z").getTime();
    const guidance = deriveGuidance(quests, "UTC", { nowMs });
    const reentry = guidance.find((g) => g.id === "reentry-cadence");
    assert.ok(reentry);
    assert.deepEqual(reentry.stretchRange, {
      startDate: "2026-11-11",
      endDate: "2026-11-14",
    });
  });
});

test("Production Completions Ledger Reconstruction & Data Integrity Fixes", async (t) => {
  await t.test("Hydrated production quests (failed: false everywhere) still uncover real expired misses, focus gaps, and rebalance proposals", () => {
    const rawDefs: Quest[] = [
      makeQuest({ id: "r-sun0", title: "Mobility", seriesId: "s-mob", recurrenceDays: [0, 1, 2, 3], createdAt: "2026-12-06T08:00:00Z" }),
      makeQuest({ id: "r-mon", title: "Mobility", seriesId: "s-mob", recurrenceDays: [0, 1, 2, 3], createdAt: "2026-12-07T08:00:00Z" }),
      makeQuest({ id: "r-tue", title: "Mobility", seriesId: "s-mob", recurrenceDays: [0, 1, 2, 3], createdAt: "2026-12-08T08:00:00Z" }),
      makeQuest({ id: "r-wed", title: "Mobility", seriesId: "s-mob", recurrenceDays: [0, 1, 2, 3], createdAt: "2026-12-09T08:00:00Z" }),
      makeQuest({ id: "r-sun1", title: "Mobility", seriesId: "s-mob", recurrenceDays: [0, 1, 2, 3], createdAt: "2026-12-13T08:00:00Z" }),
      makeQuest({ id: "r-mon2", title: "Mobility", seriesId: "s-mob", recurrenceDays: [0, 1, 2, 3], createdAt: "2026-12-14T08:00:00Z" }),
      makeQuest({ id: "r-tue2", title: "Mobility", seriesId: "s-mob", recurrenceDays: [0, 1, 2, 3], createdAt: "2026-12-15T08:00:00Z" }),
      makeQuest({ id: "r-wed2", title: "Mobility", seriesId: "s-mob", recurrenceDays: [0, 1, 2, 3], createdAt: "2026-12-16T08:00:00Z" }),
      makeQuest({ id: "r-sun2", title: "Mobility", seriesId: "s-mob", recurrenceDays: [0, 1, 2, 3], createdAt: "2026-12-20T08:00:00Z" }),
      makeQuest({ id: "r-sun3", title: "Evening stretch", seriesId: "s-stretch", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], createdAt: "2026-12-20T08:00:00Z" }),
      makeQuest({ id: "f-1", title: "Write chapter", role: "focus", createdAt: "2026-12-07T08:00:00Z" }),
      makeQuest({ id: "f-2", title: "Write chapter", role: "focus", createdAt: "2026-12-08T08:00:00Z" }),
    ].map(stripQuestCompletionFields);

    const completions: CompletionRow[] = [
      makeCompletion("r-mon", "2026-12-07"),
      makeCompletion("r-tue", "2026-12-08"),
      makeCompletion("r-wed", "2026-12-09"),
      makeCompletion("r-mon2", "2026-12-14"),
      makeCompletion("r-tue2", "2026-12-15"),
      makeCompletion("r-wed2", "2026-12-16"),
    ];
    const hydrated = hydrateQuestsWithCompletions(rawDefs, completions);
    assert.equal(hydrated.every((q) => q.failed === false), true);

    const opts = {
      timezone: "UTC",
      todayStr: "2026-12-21",
      completions,
      primaryGoal: "Finish Book",
      startDate: "2026-12-06",
      targetDate: "2027-03-06",
    };

    const summary = computeGuideSummary(hydrated, opts);
    assert.equal(summary.completed, 6);
    assert.equal(summary.missed, 6);
    assert.equal(summary.rate, 50);

    const insights = deriveInsights(hydrated, opts);
    assert.equal(insights.some((i) => i.id === "cadence-stability"), false);
    assert.ok(insights.some((i) => i.id === "focus-balance"));
    assert.ok(insights.some((i) => i.id === "recurring-friction"));

    const guidance = deriveGuidance(hydrated, "UTC", opts);
    assert.ok(guidance.some((g) => g.id === "weekday-miss-pattern"));
    assert.ok(guidance.some((g) => g.id === "focus-routine-gap"));

    const proposal = computeRebalanceProposal(hydrated, "UTC", opts);
    assert.ok(proposal !== null);
    assert.equal(proposal.actionMode, "trim");
    assert.equal(proposal.fromDayLabel, "Sun");
  });

  await t.test("Bug 1 fix: explicit startDate / targetDate before first task never fabricates blank days or bypasses cold start", () => {
    const quests: Quest[] = [
      makeQuest({
        id: "day1-focus",
        title: "Review organic chem",
        role: "focus",
        createdAt: "2026-12-10T08:00:00Z",
      }),
    ];
    // Profile created Dec 1, first task added Dec 10, today Dec 10 -> 0 closed days before Dec 10!
    const bundle = reconstructGuideEvidence(quests, "UTC", {
      todayStr: "2026-12-10",
      primaryGoal: "Pass organic chemistry exam",
      startDate: "2026-12-01",
      targetDate: "2027-03-01",
    });
    assert.equal(bundle.closedUnpausedDays.length, 0);
    assert.equal(bundle.startKey, "2026-12-10");

    const guidance = deriveGuidance(quests, "UTC", {
      todayStr: "2026-12-10",
      primaryGoal: "Pass organic chemistry exam",
      startDate: "2026-12-01",
      targetDate: "2027-03-01",
    });
    const baseline = guidance.find((g) => g.id === "early-baseline");
    assert.ok(baseline);
    assert.match(baseline.text, /main focus is set for today/i);
    assert.doesNotMatch(baseline.nextStep ?? "", /active-recall|before smaller routines/i);
    assert.doesNotMatch(`${baseline.text} ${baseline.nextStep ?? ""}`, /\bdawn\b/i);

    // Cold-start user gets 0 insights instead of phantom Dec 1-9 blank-day insights
    const insights = deriveInsights(quests, {
      timezone: "UTC",
      todayStr: "2026-12-10",
      startDate: "2026-12-01",
      targetDate: "2027-03-01",
    });
    assert.equal(insights.length, 0);
  });

  await t.test("Bug 2 fix: deferred misses sort by activeDay instead of createdAt in momentum", () => {
    // Created early (Dec 1-3) as completed, then tasks created early (Dec 1) deferred to Dec 10-12 and missed!
    const quests: Quest[] = [
      makeQuest({ id: "c1", title: "Step 1", role: "focus", linkedToGoal: true, completed: true, createdAt: "2026-12-01T08:00:00Z", resolvedAt: "2026-12-01T09:00:00Z" }),
      makeQuest({ id: "c2", title: "Step 2", role: "focus", linkedToGoal: true, completed: true, createdAt: "2026-12-02T08:00:00Z", resolvedAt: "2026-12-02T09:00:00Z" }),
      makeQuest({ id: "c3", title: "Step 3", role: "focus", linkedToGoal: true, completed: true, createdAt: "2026-12-03T08:00:00Z", resolvedAt: "2026-12-03T09:00:00Z" }),
      // Deferred misses created Dec 1, pushed to Dec 10, 11, 12
      makeQuest({ id: "m1", title: "Step 4", role: "routine", linkedToGoal: true, createdAt: "2026-12-01T07:00:00Z", scheduledFor: "2026-12-10" }),
      makeQuest({ id: "m2", title: "Step 5", role: "routine", linkedToGoal: true, createdAt: "2026-12-01T07:10:00Z", scheduledFor: "2026-12-11" }),
      makeQuest({ id: "m3", title: "Step 6", role: "routine", linkedToGoal: true, createdAt: "2026-12-01T07:20:00Z", scheduledFor: "2026-12-12" }),
    ];

    const insights = deriveInsights(quests, { timezone: "UTC", todayStr: "2026-12-13" });
    const mom = insights.find((i) => i.id === "momentum");
    assert.ok(mom, "Expected momentum insight");
    assert.ok(mom.comparison!.delta < 0, "Recent misses must trend DOWN, not be sorted earlier by createdAt");

    // Stale "up" momentum check: 3 missed -> 3 done (Dec 4..6), then 4 unpaused silent days (Dec 7..10 -> today Dec 11) must NOT cheer "trending up"
    const staleUpQuests: Quest[] = [
      makeQuest({ id: "sm1", title: "Step 1", role: "focus", linkedToGoal: true, createdAt: "2026-12-01T08:00:00Z" }),
      makeQuest({ id: "sm2", title: "Step 2", role: "focus", linkedToGoal: true, createdAt: "2026-12-02T08:00:00Z" }),
      makeQuest({ id: "sm3", title: "Step 3", role: "focus", linkedToGoal: true, createdAt: "2026-12-03T08:00:00Z" }),
      makeQuest({ id: "sc1", title: "Step 4", role: "focus", linkedToGoal: true, completed: true, createdAt: "2026-12-04T08:00:00Z", resolvedAt: "2026-12-04T09:00:00Z" }),
      makeQuest({ id: "sc2", title: "Step 5", role: "focus", linkedToGoal: true, completed: true, createdAt: "2026-12-05T08:00:00Z", resolvedAt: "2026-12-05T09:00:00Z" }),
      makeQuest({ id: "sc3", title: "Step 6", role: "focus", linkedToGoal: true, completed: true, createdAt: "2026-12-06T08:00:00Z", resolvedAt: "2026-12-06T09:00:00Z" }),
    ];
    const staleUpInsights = deriveInsights(staleUpQuests, { timezone: "UTC", todayStr: "2026-12-11" });
    assert.equal(staleUpInsights.some((i) => i.id === "momentum"), false);
  });

  await t.test("Bug 3 fix: post-midnight 00:30 AM on new day_key does not fake 24:30 late-night & orphaned rows stay unknownGoal", () => {
    const quests: Quest[] = [
      makeQuest({ id: "d1", title: "Task 1", createdAt: "2026-12-01T09:00:00Z" }),
    ];
    const completions: CompletionRow[] = [
      // Completed at 00:30 AM on Dec 2 (day_key = Dec 2) AND completed at 14:00 PM on Dec 2
      makeCompletion("d1", "2026-12-02", "2026-12-02T00:30:00Z"),
      makeCompletion("deleted-q", "2026-12-02", "2026-12-02T14:00:00Z"),
    ];
    const bundle = reconstructGuideEvidence(quests, "UTC", {
      todayStr: "2026-12-05",
      completions,
    });
    const dec2 = bundle.dailyMap.get("2026-12-02")!;
    assert.ok(Math.abs((dec2.latestCompletionLogicalHour ?? 0) - 14) < 0.01);
    assert.equal(dec2.nonGoalCompletions, 0);
    assert.equal(dec2.unknownGoalCompletions, 1);

    // Explicit prior day_key attribution (day_key = Dec 1, completed_at = Dec 2 00:30Z) DOES mark Dec 1 as 24.5
    const bundlePrior = reconstructGuideEvidence(quests, "UTC", {
      todayStr: "2026-12-05",
      completions: [makeCompletion("d1", "2026-12-01", "2026-12-02T00:30:00Z")],
    });
    assert.equal(bundlePrior.dailyMap.get("2026-12-01")?.latestCompletionLogicalHour, 24.5);
  });

  await t.test("Pause periods & ignored stretches cleanly exclude planned breaks from misses and buffer guidance", () => {
    const quests: Quest[] = [
      makeQuest({ id: "q1", title: "Practice", createdAt: "2026-12-01T09:00:00Z", completed: true, resolvedAt: "2026-12-01T09:00:00Z" }),
      makeQuest({ id: "q2", title: "Practice", createdAt: "2026-12-02T09:00:00Z", completed: true, resolvedAt: "2026-12-02T09:00:00Z" }),
      makeQuest({ id: "q3", title: "Routine", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], createdAt: "2026-12-03T09:00:00Z" }),
      makeQuest({ id: "q4", title: "Routine", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], createdAt: "2026-12-04T09:00:00Z" }),
      makeQuest({ id: "q5", title: "Routine", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], createdAt: "2026-12-05T09:00:00Z" }),
      makeQuest({ id: "q6", title: "Routine", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], createdAt: "2026-12-06T09:00:00Z" }),
    ];

    const opts = {
      timezone: "UTC",
      todayStr: "2026-12-07",
      startDate: "2026-12-01",
      targetDate: "2026-12-31",
      horizonDays: 30,
      pausePeriods: [{ startDate: "2026-12-03", endDate: "2026-12-06" }],
    };

    const summary = computeGuideSummary(quests, opts);
    assert.equal(summary.missed, 0);
    assert.equal(summary.completed, 2);

    const guidance = deriveGuidance(quests, "UTC", opts);
    assert.equal(guidance.some((g) => g.id === "reentry-cadence"), false);

    const guidanceAfterGap = deriveGuidance(quests, "UTC", { ...opts, todayStr: "2026-12-10" });
    assert.equal(guidanceAfterGap.some((g) => g.id === "reentry-cadence"), true);

    const ignoredSummary = computeGuideSummary(quests, {
      timezone: "UTC",
      todayStr: "2026-12-07",
      startDate: "2026-12-01",
      ignoredRanges: [{ startDate: "2026-12-03", endDate: "2026-12-06" }],
    });
    assert.equal(ignoredSummary.missed, 0);
  });

  await t.test("rebalance.ts integrity & offline patch seriesId/recurrenceDays Once-detachment cleanup", () => {
    const pausedQuests: Quest[] = [
      makeQuest({ id: "p1", title: "Stretch", seriesId: "s-paused", recurrenceDays: [1, 2, 3], createdAt: "2026-12-01T08:00:00Z" }),
      makeQuest({ id: "p2", title: "Stretch", seriesId: "s-paused", recurrenceDays: [1, 2, 3], createdAt: "2026-12-02T08:00:00Z" }),
      makeQuest({ id: "p3", title: "Stretch", seriesId: "s-paused", recurrenceDays: [], createdAt: "2026-12-03T08:00:00Z" }),
    ];
    assert.equal(
      computeRebalanceProposal(pausedQuests, "UTC", { todayStr: "2026-12-10" }),
      null,
    );

    // Historical Saturday occurrences on a series whose current recurrenceDays is [1..5] must NOT inflate trim remainingRate
    const weekdayQuests: Quest[] = [
      makeQuest({ id: "w1", title: "Read v1", seriesId: "s-read", recurrenceDays: [1, 2, 3, 4, 5], completed: true, createdAt: "2026-11-30T08:00:00Z", resolvedAt: "2026-11-30T08:00:00Z" }),
      makeQuest({ id: "w2", title: "Read v1", seriesId: "s-read", recurrenceDays: [1, 2, 3, 4, 5], completed: true, createdAt: "2026-12-01T08:00:00Z", resolvedAt: "2026-12-01T08:00:00Z" }),
      makeQuest({ id: "w2w", title: "Read v1", seriesId: "s-read", recurrenceDays: [1, 2, 3, 4, 5], completed: true, createdAt: "2026-12-02T08:00:00Z", resolvedAt: "2026-12-02T08:00:00Z" }),
      // Old Saturday miss before Sat was dropped from schedule (must be excluded from trim denominator!)
      makeQuest({ id: "w-old-sat", title: "Read v1", seriesId: "s-read", recurrenceDays: [1, 2, 3, 4, 5], createdAt: "2026-11-28T08:00:00Z" }),
      makeQuest({ id: "w3", title: "Read v2", seriesId: "s-read", recurrenceDays: [1, 2, 3, 4, 5], createdAt: "2026-12-03T08:00:00Z", scheduledFor: "2026-12-04" }),
      makeQuest({ id: "w-mon2", title: "Read v2", seriesId: "s-read", recurrenceDays: [1, 2, 3, 4, 5], completed: true, createdAt: "2026-12-07T08:00:00Z", resolvedAt: "2026-12-07T08:00:00Z" }),
      makeQuest({ id: "w-tue2", title: "Read v2", seriesId: "s-read", recurrenceDays: [1, 2, 3, 4, 5], completed: true, createdAt: "2026-12-08T08:00:00Z", resolvedAt: "2026-12-08T08:00:00Z" }),
      makeQuest({ id: "w-wed2", title: "Read v2", seriesId: "s-read", recurrenceDays: [1, 2, 3, 4, 5], completed: true, createdAt: "2026-12-09T08:00:00Z", resolvedAt: "2026-12-09T08:00:00Z" }),
      makeQuest({ id: "w-thu2", title: "Read v2", seriesId: "s-read", recurrenceDays: [1, 2, 3, 4, 5], completed: true, createdAt: "2026-12-10T08:00:00Z", resolvedAt: "2026-12-10T08:00:00Z" }),
      makeQuest({ id: "w4", title: "Read v2", seriesId: "s-read", recurrenceDays: [1, 2, 3, 4, 5], createdAt: "2026-12-11T08:00:00Z" }),
    ];
    const trimProp = computeRebalanceProposal(weekdayQuests, "UTC", { todayStr: "2026-12-12" });
    assert.ok(trimProp !== null);
    assert.equal(trimProp.actionMode, "trim");
    assert.equal(trimProp.fromDayLabel, "Fri");
    assert.equal(trimProp.questTitle, "Read v2");
    assert.equal(trimProp.toDayRate, 1, "Old unscheduled Saturday miss must not dilute remaining weekday rate");
    assert.equal(trimProp.toDaySample, 7);

    // Real Sat success on other routines (100% across 2 checks) -> move -> Sat with transparent toDaySource="other-routines"
    const cleanWeekdayQuests = weekdayQuests.filter((q) => q.id !== "w-old-sat");
    const withRealSatData: Quest[] = [
      ...cleanWeekdayQuests,
      makeQuest({ id: "sat1", title: "Other", seriesId: "s-other", recurrenceDays: [0, 6], completed: true, createdAt: "2026-12-05T09:00:00Z", resolvedAt: "2026-12-05T09:00:00Z" }),
      makeQuest({ id: "sat2", title: "Other", seriesId: "s-other", recurrenceDays: [0, 6], completed: true, createdAt: "2026-12-12T09:00:00Z", resolvedAt: "2026-12-12T09:00:00Z" }),
    ];
    const moveProp = computeRebalanceProposal(withRealSatData, "UTC", { todayStr: "2026-12-13" });
    assert.ok(moveProp !== null);
    assert.equal(moveProp.actionMode, "move");
    assert.equal(moveProp.toDayLabel, "Sat");
    assert.equal(moveProp.toDaySource, "other-routines");
    assert.match(moveProp.caveat ?? "", /other routines/i);

    // Switching recurring quest to "Once" cleans sibling recurrenceDays & seriesId via offline patch
    const detached = applyOfflineQueueLocally(
      [makeQuest({ id: "old-comp", title: "Read", seriesId: "s-read", recurrenceDays: [1, 2, 3, 4, 5], completed: true })],
      [{ op: "patch", questId: "old-comp", updates: { recurrenceDays: null, seriesId: null } }],
    );
    assert.equal(detached[0].recurrenceDays, undefined);
    assert.equal(detached[0].seriesId, undefined);
  });

  await t.test("trajectoryPositionGuidance works on production pace even when q.failed === false everywhere", () => {
    const quests: Quest[] = [1, 2, 3, 4].map((d) =>
      makeQuest({
        id: `q-${d}`,
        title: `Goal step ${d}`,
        role: "focus",
        linkedToGoal: true,
        completed: true,
        failed: false,
        createdAt: `2026-12-0${d}T09:00:00Z`,
        resolvedAt: `2026-12-0${d}T09:00:00Z`,
      }),
    );
    // Target horizon 30d -> buffer 3. By Dec 12 (11 elapsed closed days), 4 done -> 7 misses > 3 buffer!
    const guidance = deriveGuidance(quests, "UTC", {
      todayStr: "2026-12-12",
      nowMs: Date.parse("2026-12-12T12:00:00Z"),
      startDate: "2026-12-01",
      targetDate: "2026-12-31",
      horizonDays: 30,
    });
    // buffer-margin:exhausted deduplicates trajectory-position in deriveGuidance, OR verify buffer-margin catches the live deficit!
    const buf = guidance.find((g) => g.id === "buffer-margin");
    assert.ok(buf);
    assert.match(buf.text, /\+4 days/);
    assert.doesNotMatch(buf.caveat, /add Pause in Profile/i);
  });
});

test("Non-Obvious High-Signal Behavioral Insights & Confound Guards", async (t) => {
  await t.test("Off-Baseline Stretch Shield catches >=3 day quiet stretch after steady progress and enables break marking", () => {
    const quests: Quest[] = [];
    const completions: CompletionRow[] = [];
    // Steady Dec 1-5 (5/5 active) -> Quiet stretch Dec 6-9 (4 blank days) -> Return Dec 10
    for (const day of ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-10"]) {
      const id = `q-${day}`;
      quests.push(makeQuest({ id, title: "Daily step", role: "focus", createdAt: `${day}T09:00:00Z` }));
      completions.push(makeCompletion(id, day));
    }
    const hydrated = hydrateQuestsWithCompletions(quests, completions);
    const opts = {
      timezone: "UTC",
      todayStr: "2026-12-11",
      startDate: "2026-12-01",
      completions,
    };

    const insights = deriveInsights(hydrated, opts);
    const shield = insights.find((i) => i.id === "off-baseline-stretch");
    assert.ok(shield, "Expected off-baseline-stretch shield");
    assert.equal(shield.actionKind, "mark-break");
    assert.deepEqual(shield.stretchRange, {
      startDate: "2026-12-06",
      endDate: "2026-12-09",
    });

    // Marking the stretch as a planned break excludes it cleanly from insights
    const afterMark = deriveInsights(hydrated, {
      ...opts,
      ignoredRanges: [shield.stretchRange!],
    });
    assert.equal(afterMark.some((i) => i.id === "off-baseline-stretch"), false);
  });

  await t.test("Reserve-Protection Turnaround rewards 4+ recent goal days stabilizing a tight flex bank", () => {
    const quests: Quest[] = [];
    const completions: CompletionRow[] = [];
    // Start Dec 1, 30d goal (buffer = 3). Miss Dec 1..5 (5 misses > 3 buffer, +2d shift).
    // Then Dec 6, 7, 8, 9, 10 all goal-linked DONE!
    for (const day of ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"]) {
      const id = `g-${day}`;
      quests.push(makeQuest({ id, title: "Core step", role: "focus", linkedToGoal: true, createdAt: `${day}T09:00:00Z` }));
      completions.push(makeCompletion(id, day));
    }
    const hydrated = hydrateQuestsWithCompletions(quests, completions);
    const insights = deriveInsights(hydrated, {
      timezone: "UTC",
      todayStr: "2026-12-11",
      nowMs: Date.parse("2026-12-11T12:00:00Z"),
      startDate: "2026-12-01",
      targetDate: "2026-12-31",
      horizonDays: 30,
      completions,
    });
    const turnaround = insights.find((i) => i.id === "reserve-turnaround");
    assert.ok(turnaround, "Expected reserve-turnaround insight");
    assert.match(turnaround.observation, /5 goal days kept your finish date from slipping/i);
    assert.match(turnaround.evidence, /banked 5 goal days/i);
  });

  await t.test("Inverted Priority Avoidance triggers ONLY when Optional/Important beats Essential by >=20%", () => {
    // Essential 25% (1/4) vs Optional 75% (3/4) -> triggers priority-avoidance
    const avoidedQuests: Quest[] = [
      makeQuest({ id: "e1", title: "Essential 1", priority: "Essential", completed: true, createdAt: "2026-12-01T09:00:00Z" }),
      makeQuest({ id: "e2", title: "Essential 2", priority: "Essential", createdAt: "2026-12-02T09:00:00Z" }),
      makeQuest({ id: "e3", title: "Essential 3", priority: "Essential", createdAt: "2026-12-03T09:00:00Z" }),
      makeQuest({ id: "e4", title: "Essential 4", priority: "Essential", createdAt: "2026-12-04T09:00:00Z" }),
      makeQuest({ id: "o1", title: "Optional 1", priority: "Optional", completed: true, createdAt: "2026-12-01T11:00:00Z" }),
      makeQuest({ id: "o2", title: "Optional 2", priority: "Optional", completed: true, createdAt: "2026-12-02T11:00:00Z" }),
      makeQuest({ id: "o3", title: "Optional 3", priority: "Optional", completed: true, createdAt: "2026-12-03T11:00:00Z" }),
      makeQuest({ id: "o4", title: "Optional 4", priority: "Optional", createdAt: "2026-12-04T11:00:00Z" }),
    ];
    const avoidedInsights = deriveInsights(avoidedQuests, { timezone: "UTC", todayStr: "2026-12-05" });
    assert.ok(avoidedInsights.some((i) => i.id === "priority-avoidance"));

    // Obvious normal case: Essential 100% (4/4) vs Optional 25% (1/4) -> MUST stay silent
    const normalQuests: Quest[] = [
      makeQuest({ id: "ne1", title: "Essential 1", priority: "Essential", completed: true, createdAt: "2026-12-01T09:00:00Z" }),
      makeQuest({ id: "ne2", title: "Essential 2", priority: "Essential", completed: true, createdAt: "2026-12-02T09:00:00Z" }),
      makeQuest({ id: "ne3", title: "Essential 3", priority: "Essential", completed: true, createdAt: "2026-12-03T09:00:00Z" }),
      makeQuest({ id: "ne4", title: "Essential 4", priority: "Essential", completed: true, createdAt: "2026-12-04T09:00:00Z" }),
      makeQuest({ id: "no1", title: "Optional 1", priority: "Optional", completed: true, createdAt: "2026-12-01T11:00:00Z" }),
      makeQuest({ id: "no2", title: "Optional 2", priority: "Optional", createdAt: "2026-12-02T11:00:00Z" }),
      makeQuest({ id: "no3", title: "Optional 3", priority: "Optional", createdAt: "2026-12-03T11:00:00Z" }),
      makeQuest({ id: "no4", title: "Optional 4", priority: "Optional", createdAt: "2026-12-04T11:00:00Z" }),
    ];
    const normalInsights = deriveInsights(normalQuests, { timezone: "UTC", todayStr: "2026-12-05" });
    assert.equal(normalInsights.some((i) => i.id === "priority-avoidance"), false);
  });

  await t.test("Weekday vs Weekend Rhythm Split catches >=30% split across >=4 tasks each and stays silent when weekend < 4", () => {
    const splitQuests: Quest[] = [
      // 5 weekdays (Mon-Fri Dec 7-11) completed 100%
      makeQuest({ id: "wk1", title: "Routine", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], completed: true, createdAt: "2026-12-07T09:00:00Z" }),
      makeQuest({ id: "wk2", title: "Routine", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], completed: true, createdAt: "2026-12-08T09:00:00Z" }),
      makeQuest({ id: "wk3", title: "Routine", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], completed: true, createdAt: "2026-12-09T09:00:00Z" }),
      makeQuest({ id: "wk4", title: "Routine", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], completed: true, createdAt: "2026-12-10T09:00:00Z" }),
      makeQuest({ id: "wk5", title: "Routine", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], completed: true, createdAt: "2026-12-11T09:00:00Z" }),
      // 4 weekends (Dec 5, 6, 12, 13) missed (0%)
      makeQuest({ id: "we1", title: "Routine", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], createdAt: "2026-12-05T09:00:00Z" }),
      makeQuest({ id: "we2", title: "Routine", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], createdAt: "2026-12-06T09:00:00Z" }),
      makeQuest({ id: "we3", title: "Routine", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], createdAt: "2026-12-12T09:00:00Z" }),
      makeQuest({ id: "we4", title: "Routine", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], createdAt: "2026-12-13T09:00:00Z" }),
    ];
    const insights = deriveInsights(splitQuests, { timezone: "UTC", todayStr: "2026-12-14" });
    const split = insights.find((i) => i.id === "weekday-weekend-split");
    assert.ok(split, "Expected weekday-weekend-split insight");
    assert.match(split.observation, /holds on weekdays \(100%\), then drops on weekends \(0%\)/i);
    assert.equal(insights.some((i) => i.id === "midweek-crash"), false, "Should deduplicate weekly-rhythm");
  });

  await t.test("Comeback Pattern identifies consistent restart trigger across >=3 multi-day breaks", () => {
    const quests: Quest[] = [];
    const completions: CompletionRow[] = [];
    // 3 multi-day gaps (>=2 blank days each): restarts on Dec 4, Dec 8, Dec 12 all led with "10m walk" (s-walk)
    for (const day of ["2026-12-01", "2026-12-04", "2026-12-05", "2026-12-08", "2026-12-09", "2026-12-12"]) {
      const id = `w-${day}`;
      quests.push(makeQuest({ id, title: "10m walk", role: "routine", seriesId: "s-walk", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], createdAt: `${day}T09:00:00Z` }));
      completions.push(makeCompletion(id, day));
    }
    const hydrated = hydrateQuestsWithCompletions(quests, completions);
    const insights = deriveInsights(hydrated, {
      timezone: "UTC",
      todayStr: "2026-12-13",
      completions,
    });
    const comeback = insights.find((i) => i.id === "comeback-pattern");
    assert.ok(comeback, "Expected comeback-pattern insight");
    assert.equal(comeback.targetSeriesId, "s-walk");
    assert.match(comeback.observation, /10m walk/);
  });

  await t.test("Within-Role Broad-Title Friction catches vague Focus titles without confounding Focus vs Routine", () => {
    const quests: Quest[] = [
      // Broad Focus tasks (3 missed)
      makeQuest({ id: "fb1", title: "Work on project", role: "focus", createdAt: "2026-12-01T09:00:00Z" }),
      makeQuest({ id: "fb2", title: "Study chemistry", role: "focus", createdAt: "2026-12-02T09:00:00Z" }),
      makeQuest({ id: "fb3", title: "Organize notes", role: "focus", createdAt: "2026-12-03T09:00:00Z" }),
      // Concrete sized Focus tasks (3 completed)
      makeQuest({ id: "fc1", title: "Solve 10 problems", role: "focus", completed: true, createdAt: "2026-12-04T09:00:00Z" }),
      makeQuest({ id: "fc2", title: "Write 300 words", role: "focus", completed: true, createdAt: "2026-12-05T09:00:00Z" }),
      makeQuest({ id: "fc3", title: "Code for 30 mins", role: "focus", completed: true, createdAt: "2026-12-06T09:00:00Z" }),
    ];
    const insights = deriveInsights(quests, { timezone: "UTC", todayStr: "2026-12-07" });
    const broad = insights.find((i) => i.id === "broad-task-friction");
    assert.ok(broad, "Expected broad-task-friction within Focus tasks");
    assert.match(broad.caveat, /main focus tasks only against other main focus tasks/i);

    // If all Focus tasks are broad & missed while all Routines are concrete & done, broad-task-friction MUST NOT confound roles!
    const crossRoleOnly: Quest[] = [
      makeQuest({ id: "xf1", title: "Work on project", role: "focus", createdAt: "2026-12-01T09:00:00Z" }),
      makeQuest({ id: "xf2", title: "Study chemistry", role: "focus", createdAt: "2026-12-02T09:00:00Z" }),
      makeQuest({ id: "xf3", title: "Organize notes", role: "focus", createdAt: "2026-12-03T09:00:00Z" }),
      makeQuest({ id: "xr1", title: "Walk 10 mins", role: "routine", completed: true, createdAt: "2026-12-04T09:00:00Z" }),
      makeQuest({ id: "xr2", title: "Read 15 pages", role: "routine", completed: true, createdAt: "2026-12-05T09:00:00Z" }),
      makeQuest({ id: "xr3", title: "Stretch 5 mins", role: "routine", completed: true, createdAt: "2026-12-06T09:00:00Z" }),
    ];
    const crossRoleInsights = deriveInsights(crossRoleOnly, { timezone: "UTC", todayStr: "2026-12-07" });
    assert.equal(crossRoleInsights.some((i) => i.id === "broad-task-friction"), false);
  });

  await t.test("Heavy-day binge hangover (3+ tasks followed by scheduled blank next day + DAILY_UNIT_CAP awareness) & off-day confound guard", () => {
    const quests: Quest[] = [];
    const completions: CompletionRow[] = [];

    const addCompleted = (id: string, day: string, hour: number, linkedToGoal = true) => {
      const iso = `${day}T${String(hour).padStart(2, "0")}:00:00Z`;
      quests.push(makeQuest({ id, title: `Task ${id}`, role: hour === 9 ? "focus" : "routine", linkedToGoal, createdAt: iso }));
      completions.push(makeCompletion(id, day, iso));
    };

    addCompleted("h1a", "2026-12-01", 9);
    addCompleted("h1b", "2026-12-01", 12);
    addCompleted("h1c", "2026-12-01", 15);
    addCompleted("h2a", "2026-12-03", 9);
    addCompleted("h2b", "2026-12-03", 12);
    addCompleted("h2c", "2026-12-03", 15);
    addCompleted("h3a", "2026-12-05", 9);
    addCompleted("h3b", "2026-12-05", 12);
    addCompleted("h3c", "2026-12-05", 15);
    addCompleted("s1", "2026-12-07", 9);
    addCompleted("s2", "2026-12-08", 9);
    addCompleted("s3", "2026-12-09", 9);
    addCompleted("s4", "2026-12-10", 9);
    addCompleted("s5", "2026-12-11", 9);

    const hydrated = hydrateQuestsWithCompletions(quests, completions);
    const opts = {
      timezone: "UTC",
      todayStr: "2026-12-12",
      startDate: "2026-12-01",
      targetDate: "2027-03-01",
      completions,
      primaryGoal: "Ship App",
    };

    const insights = deriveInsights(hydrated, opts);
    const binge = insights.find((i) => i.id === "binge-hangover");
    assert.ok(binge, "Expected binge-hangover insight");
    assert.ok(binge.caveat && binge.caveat.length > 10);
    assert.match(binge.evidence, /counts as 1 goal day/i);

    const guidance = deriveGuidance(hydrated, "UTC", opts);
    assert.ok(guidance.some((g) => g.id === "binge-cap"));

    // Bug 4 confound guard: Weekdays-only [1..5] user doing 3 tasks on Fridays (Dec 4, 11, 18) and resting on Sat/Sun MUST NOT trigger binge-hangover
    const weekdayOnlyQuests: Quest[] = [];
    const weekdayOnlyCompletions: CompletionRow[] = [];
    for (const day of ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-15", "2026-12-16"]) {
      const id = `wk-${day}`;
      weekdayOnlyQuests.push(makeQuest({ id, title: "Weekday", seriesId: "s-wk", recurrenceDays: [1, 2, 3, 4, 5], createdAt: `${day}T09:00:00Z` }));
      weekdayOnlyCompletions.push(makeCompletion(id, day));
    }
    for (const fri of ["2026-12-04", "2026-12-11", "2026-12-18"]) {
      for (const n of [1, 2, 3]) {
        const id = `fri-${fri}-${n}`;
        weekdayOnlyQuests.push(makeQuest({ id, title: "Weekday", seriesId: n === 1 ? "s-wk" : undefined, recurrenceDays: n === 1 ? [1, 2, 3, 4, 5] : undefined, createdAt: `${fri}T0${8 + n}:00:00Z` }));
        weekdayOnlyCompletions.push(makeCompletion(id, fri, `${fri}T0${8 + n}:00:00Z`));
      }
    }
    const wkInsights = deriveInsights(
      hydrateQuestsWithCompletions(weekdayOnlyQuests, weekdayOnlyCompletions),
      { timezone: "UTC", todayStr: "2026-12-19", completions: weekdayOnlyCompletions },
    );
    assert.equal(wkInsights.some((i) => i.id === "binge-hangover"), false, "Weekend off-days must not look like binge crashes");
  });

  await t.test("Launchpad (keystone) routine, zombie drag routine, and lockstep all-or-nothing confound guard", () => {
    const quests: Quest[] = [];
    const completions: CompletionRow[] = [];

    const addOcc = (id: string, day: string, role: "focus" | "routine", done: boolean, seriesId?: string, title = "Step") => {
      const iso = `${day}T09:00:00Z`;
      quests.push(makeQuest({ id, title, role, seriesId, recurrenceDays: seriesId ? [0, 1, 2, 3, 4, 5, 6] : undefined, createdAt: iso }));
      if (done) completions.push(makeCompletion(id, day, iso));
    };

    for (let i = 1; i <= 4; i++) {
      const day = `2026-12-0${i}`;
      addOcc(`f-${i}`, day, "focus", true, undefined, "Core Build");
      addOcc(`walk-${i}`, day, "routine", true, "s-walk", "10m walk");
      addOcc(`cold-${i}`, day, "routine", false, "s-cold", "Cold shower");
    }
    for (let i = 5; i <= 7; i++) {
      const day = `2026-12-0${i}`;
      addOcc(`f-${i}`, day, "focus", false, undefined, "Core Build");
      addOcc(`walk-${i}`, day, "routine", false, "s-walk", "10m walk");
      addOcc(`cold-${i}`, day, "routine", false, "s-cold", "Cold shower");
    }

    const hydrated = hydrateQuestsWithCompletions(quests, completions);
    const insights = deriveInsights(hydrated, {
      timezone: "UTC",
      todayStr: "2026-12-08",
      completions,
    });

    const launchpad = insights.find((i) => i.id === "launchpad-routine");
    assert.ok(launchpad, "Expected launchpad-routine insight");
    assert.equal(launchpad.targetSeriesId, "s-walk");

    const drag = insights.find((i) => i.id === "drag-routine");
    assert.ok(drag, "Expected drag-routine insight (must outrank generic recurring-friction)");
    assert.equal(drag.targetSeriesId, "s-cold");

    // Lockstep all-or-nothing user (on active days EVERY routine & focus passes, on zero days NOTHING passes) must NOT trigger fake launchpad
    const lockstepQuests: Quest[] = [];
    const lockstepCompletions: CompletionRow[] = [];
    for (let i = 1; i <= 6; i++) {
      const day = `2026-12-0${i}`;
      const active = i <= 3;
      lockstepQuests.push(makeQuest({ id: `lf-${i}`, title: "Focus", role: "focus", createdAt: `${day}T09:00:00Z` }));
      lockstepQuests.push(makeQuest({ id: `lr-${i}`, title: "Walk", role: "routine", seriesId: "s-lock", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], createdAt: `${day}T09:00:00Z` }));
      if (active) {
        lockstepCompletions.push(makeCompletion(`lf-${i}`, day));
        lockstepCompletions.push(makeCompletion(`lr-${i}`, day));
      }
    }
    const lockstepInsights = deriveInsights(
      hydrateQuestsWithCompletions(lockstepQuests, lockstepCompletions),
      { timezone: "UTC", todayStr: "2026-12-07", completions: lockstepCompletions },
    );
    assert.equal(lockstepInsights.some((i) => i.id === "launchpad-routine"), false);
  });

  await t.test("Post-win coasting, Midweek crash, and Late-night hangover with widget/batch exclusion", () => {
    // Post-win coasting
    const coastQuests: Quest[] = [];
    const coastCompletions: CompletionRow[] = [];
    const activeDays = [
      "2026-12-01", "2026-12-02", "2026-12-03",
      "2026-12-05", "2026-12-06", "2026-12-07",
      "2026-12-09", "2026-12-10", "2026-12-11",
      "2026-12-13", "2026-12-14",
      "2026-12-15", "2026-12-16",
    ];
    for (const day of activeDays) {
      const id = `q-${day}`;
      coastQuests.push(makeQuest({ id, title: "Daily step", role: "focus", createdAt: `${day}T10:00:00Z` }));
      coastCompletions.push(makeCompletion(id, day));
    }
    const coastInsights = deriveInsights(hydrateQuestsWithCompletions(coastQuests, coastCompletions), {
      timezone: "UTC",
      todayStr: "2026-12-17",
      startDate: "2026-12-01",
      completions: coastCompletions,
    });
    assert.ok(coastInsights.some((i) => i.id === "post-win-coasting"));

    // Midweek crash vs Mon-Wed-only
    const crashQuests: Quest[] = [
      makeQuest({ id: "m1", title: "Step", completed: true, createdAt: "2026-11-30T10:00:00Z", resolvedAt: "2026-11-30T10:00:00Z" }),
      makeQuest({ id: "m2", title: "Step", completed: true, createdAt: "2026-12-01T10:00:00Z", resolvedAt: "2026-12-01T10:00:00Z" }),
      makeQuest({ id: "m3", title: "Step", completed: true, createdAt: "2026-12-07T10:00:00Z", resolvedAt: "2026-12-07T10:00:00Z" }),
      makeQuest({ id: "m4", title: "Step", completed: true, createdAt: "2026-12-08T10:00:00Z", resolvedAt: "2026-12-08T10:00:00Z" }),
      makeQuest({ id: "l1", title: "Step", createdAt: "2026-12-03T10:00:00Z" }),
      makeQuest({ id: "l2", title: "Step", createdAt: "2026-12-04T10:00:00Z" }),
      makeQuest({ id: "l3", title: "Step", createdAt: "2026-12-05T10:00:00Z" }),
      makeQuest({ id: "l4", title: "Step", createdAt: "2026-12-10T10:00:00Z" }),
    ];
    assert.ok(deriveInsights(crashQuests, { timezone: "UTC", todayStr: "2026-12-11" }).some((i) => i.id === "midweek-crash"));

    const monWedQuests: Quest[] = [
      makeQuest({ id: "mw1", title: "Step", completed: true, createdAt: "2026-11-30T10:00:00Z", resolvedAt: "2026-11-30T10:00:00Z" }),
      makeQuest({ id: "mw2", title: "Step", completed: true, createdAt: "2026-12-01T10:00:00Z", resolvedAt: "2026-12-01T10:00:00Z" }),
      makeQuest({ id: "mw3", title: "Step", completed: true, createdAt: "2026-12-02T10:00:00Z", resolvedAt: "2026-12-02T10:00:00Z" }),
      makeQuest({ id: "mw4", title: "Step", completed: true, createdAt: "2026-12-07T10:00:00Z", resolvedAt: "2026-12-07T10:00:00Z" }),
      makeQuest({ id: "mw5", title: "Step", completed: true, createdAt: "2026-12-08T10:00:00Z", resolvedAt: "2026-12-08T10:00:00Z" }),
    ];
    assert.equal(deriveInsights(monWedQuests, { timezone: "UTC", todayStr: "2026-12-11" }).some((i) => i.id === "midweek-crash"), false);

    // Late-night hangover
    const lateQuests: Quest[] = [];
    const lateCompletions: CompletionRow[] = [];
    for (const day of ["2026-12-01", "2026-12-03", "2026-12-05"]) {
      const id = `late-${day}`;
      lateQuests.push(makeQuest({ id, title: "Late step", createdAt: `${day}T09:00:00Z` }));
      lateCompletions.push(makeCompletion(id, day, `${day}T22:30:00Z`));
    }
    for (const day of ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"]) {
      const id = `early-${day}`;
      lateQuests.push(makeQuest({ id, title: "Day step", createdAt: `${day}T09:00:00Z` }));
      lateCompletions.push(makeCompletion(id, day, `${day}T10:00:00Z`));
    }
    const hydratedLate = hydrateQuestsWithCompletions(lateQuests, lateCompletions);
    const lateInsights = deriveInsights(hydratedLate, {
      timezone: "UTC",
      todayStr: "2026-12-12",
      startDate: "2026-12-01",
      completions: lateCompletions,
    });
    const lateInsight = lateInsights.find((i) => i.id === "late-night-hangover");
    assert.ok(lateInsight);
    assert.match(lateInsight.caveat, /widget|checked off/i);

    // Clustered widget/batch flush suppresses late-night-hangover
    const batchQuests = [...lateQuests];
    const batchCompletions = [...lateCompletions];
    for (const day of ["2026-12-01", "2026-12-03", "2026-12-05"]) {
      const id2 = `late-batch-${day}`;
      batchQuests.push(makeQuest({ id: id2, title: "Widget flush", createdAt: `${day}T09:00:00Z` }));
      batchCompletions.push(makeCompletion(id2, day, `${day}T22:30:10Z`));
    }
    const batchInsights = deriveInsights(
      hydrateQuestsWithCompletions(batchQuests, batchCompletions),
      { timezone: "UTC", todayStr: "2026-12-12", startDate: "2026-12-01", completions: batchCompletions },
    );
    assert.equal(batchInsights.some((i) => i.id === "late-night-hangover"), false);
  });

  await t.test("Silent deferral loop, separated repeated-commitment, and Quiet Flex-Bank Drain (all-green-no-goal)", () => {
    const quests: Quest[] = [
      makeQuest({ id: "d1", title: "Tax prep", createdAt: "2026-12-01T09:00:00Z", scheduledFor: "2026-12-02", linkedToGoal: false }),
      makeQuest({ id: "d2", title: "Inbox zero", createdAt: "2026-12-03T09:00:00Z", scheduledFor: "2026-12-04", linkedToGoal: false }),
      makeQuest({ id: "d3", title: "Organize files", createdAt: "2026-12-05T09:00:00Z", scheduledFor: "2026-12-06", linkedToGoal: false }),
      makeQuest({ id: "cd1", title: "Clean desk", createdAt: "2026-12-01T09:00:00Z", linkedToGoal: false }),
      makeQuest({ id: "cd2", title: "Clean desk", createdAt: "2026-12-03T09:00:00Z", linkedToGoal: false }),
      makeQuest({ id: "cd3", title: "Clean desk", createdAt: "2026-12-05T09:00:00Z", linkedToGoal: false }),
      makeQuest({ id: "ng1", title: "Drink water", completed: true, linkedToGoal: false, createdAt: "2026-12-02T10:00:00Z", resolvedAt: "2026-12-02T10:00:00Z" }),
      makeQuest({ id: "ng2", title: "Walk dog", completed: true, linkedToGoal: false, createdAt: "2026-12-04T10:00:00Z", resolvedAt: "2026-12-04T10:00:00Z" }),
      makeQuest({ id: "ng3", title: "Journal", completed: true, linkedToGoal: false, createdAt: "2026-12-06T10:00:00Z", resolvedAt: "2026-12-06T10:00:00Z" }),
      makeQuest({ id: "ng4", title: "Stretch", completed: true, linkedToGoal: false, createdAt: "2026-12-07T10:00:00Z", resolvedAt: "2026-12-07T10:00:00Z" }),
    ];

    const opts = {
      timezone: "UTC",
      todayStr: "2026-12-08",
      nowMs: Date.parse("2026-12-08T12:00:00Z"),
      startDate: "2026-12-01",
      targetDate: "2026-12-31",
      horizonDays: 30,
      primaryGoal: "Launch App",
    };
    const insights = deriveInsights(quests, opts);
    assert.ok(insights.some((i) => i.id === "silent-deferral-loop"));
    const flexDrain = insights.find((i) => i.id === "all-green-no-goal");
    assert.ok(flexDrain);
    assert.match(flexDrain.evidence, /extra days/i);

    const guidance = deriveGuidance(quests, "UTC", opts);
    const repeat = guidance.find((g) => g.id === "repeated-commitment");
    assert.ok(repeat);
    assert.match(repeat.nextStep ?? "", /specific first action|drop/i);
  });

  await t.test("User feedback overrides, experiment evaluation, clearNavSignals, and material buildGuideSignalKey", () => {
    const store = createMemoryStorage();
    const uid = "u-feedback-1";
    clearGuideFeedback(uid, store);

    let fb = dismissGuideInsight(
      uid,
      { insightId: "binge-hangover", fingerprint: "binge-hangover:cap", reason: "not-a-pattern" },
      "2026-12-10T12:00:00Z",
      store,
    );
    assert.equal(isInsightDismissed(fb, "binge-hangover", "binge-hangover:cap"), true);

    fb = addIgnoredStretch(
      uid,
      { startDate: "2026-12-03", endDate: "2026-12-06", label: "Flu week" },
      "2026-12-10T12:00:00Z",
      store,
    );
    assert.equal(fb.ignoredStretches.length, 1);

    fb = startGuideExperiment(
      uid,
      {
        insightId: "focus-balance",
        title: "Focus first",
        actionCopy: "Start main focus before checking routines",
        startDate: "2026-12-10",
        durationDays: 7,
        baselineRate: 0.35,
      },
      "2026-12-10T12:00:00Z",
      store,
    );
    assert.equal(fb.experiments[0].endDate, "2026-12-17");
    assert.equal(fb.experiments[0].status, "active");

    const bundle = reconstructGuideEvidence(
      [
        makeQuest({ id: "ex1", title: "Focus", role: "focus", completed: true, createdAt: "2026-12-11T09:00:00Z", resolvedAt: "2026-12-11T09:00:00Z" }),
        makeQuest({ id: "ex2", title: "Focus", role: "focus", completed: true, createdAt: "2026-12-12T09:00:00Z", resolvedAt: "2026-12-12T09:00:00Z" }),
      ],
      "UTC",
      { todayStr: "2026-12-13" },
    );
    const evals = evaluateGuideExperiments(fb, bundle);
    assert.equal(evals[0].completed, 2);
    assert.equal(evals[0].currentRate, 1);
    assert.equal(evals[0].delta, 0.65);

    fb = resolveGuideExperiment(uid, fb.experiments[0].id, "kept", store);
    assert.equal(fb.experiments[0].status, "kept");

    const filters = getActiveDismissalFilters(fb, Date.parse("2026-12-12T12:00:00Z"));
    assert.equal(filters.dismissedIds.has("binge-hangover"), true);

    // "already-know" suppresses only matching fingerprint (14d TTL) and lets changed fingerprint resurface
    fb = dismissGuideInsight(
      uid,
      { insightId: "momentum", fingerprint: "momentum:up", reason: "already-know" },
      "2026-12-10T12:00:00Z",
      store,
    );
    assert.equal(isInsightDismissed(fb, "momentum", "momentum:up", Date.parse("2026-12-15T12:00:00Z")), true);
    assert.equal(isInsightDismissed(fb, "momentum", "momentum:down", Date.parse("2026-12-15T12:00:00Z")), false);
    assert.equal(isInsightDismissed(fb, "momentum", "momentum:up", Date.parse("2026-12-26T12:00:00Z")), false);

    fb = restoreGuideInsight(uid, "binge-hangover", store);
    fb = restoreGuideInsight(uid, "momentum", store);
    assert.equal(readGuideFeedback(uid, store).dismissed.length, 0);

    // Nav signal seen + clearNavSignals lifecycle
    markGuideSignalSeen(uid, "i:focus-balance");
    assert.equal(isGuideSignalUnseen(uid, "i:focus-balance"), false);
    clearNavSignals(uid);
    assert.equal(isGuideSignalUnseen(uid, "i:focus-balance"), true);

    const keyUp = buildGuideSignalKey(
      [{ id: "weekday-miss-pattern", fingerprint: "weekday-miss-pattern:Sun" }],
      [{ id: "momentum", fingerprint: "momentum:up" }],
    );
    const keyDown = buildGuideSignalKey(
      [{ id: "weekday-miss-pattern", fingerprint: "weekday-miss-pattern:Thu" }],
      [{ id: "momentum", fingerprint: "momentum:down" }],
    );
    assert.notEqual(keyUp, keyDown);

    const keyDismissed = buildGuideSignalKey(
      [{ id: "weekday-miss-pattern", fingerprint: "weekday-miss-pattern:Thu" }],
      [{ id: "momentum", fingerprint: "momentum:down" }],
      { dismissedIds: new Set(["momentum"]) },
    );
    assert.equal(keyDismissed, "g:weekday-miss-pattern:Thu");
  });

  await t.test("Global brand, plain-language & room-for-error guard across all outputs", () => {
    const quests: Quest[] = [];
    const completions: CompletionRow[] = [];
    for (let i = 1; i <= 14; i++) {
      const day = `2026-12-${String(i).padStart(2, "0")}`;
      quests.push(
        makeQuest({
          id: `f-${i}`,
          title: i % 2 === 0 ? "Build core module" : "Ship 1 section",
          role: "focus",
          priority: i % 3 === 0 ? "Essential" : "Optional",
          linkedToGoal: i % 2 === 0,
          createdAt: `${day}T09:00:00Z`,
          scheduledFor: i % 4 === 0 ? `2026-12-${String(i + 1).padStart(2, "0")}` : undefined,
        }),
      );
      quests.push(
        makeQuest({
          id: `r-${i}`,
          title: "Quick walk",
          role: "routine",
          seriesId: "s-walk",
          recurrenceDays: [0, 1, 2, 3, 4, 5, 6],
          linkedToGoal: false,
          createdAt: `${day}T09:00:00Z`,
        }),
      );
      if (i % 3 !== 0) {
        completions.push(makeCompletion(`r-${i}`, day, `${day}T11:00:00Z`));
      }
      if (i === 2 || i === 5) {
        completions.push(makeCompletion(`f-${i}`, day, `${day}T22:45:00Z`));
      }
    }

    const hydrated = hydrateQuestsWithCompletions(quests, completions);
    const opts = {
      timezone: "UTC",
      todayStr: "2026-12-16",
      startDate: "2026-12-01",
      targetDate: "2026-12-31",
      horizonDays: 30,
      completions,
      primaryGoal: "Ship v1",
    };

    const guidance = deriveGuidance(hydrated, "UTC", opts);
    const insights = deriveInsights(hydrated, opts);
    const feed = deriveGuideFeed(hydrated, "UTC", opts);
    assert.ok(guidance.length > 0 && insights.length > 0 && feed.all.length > 0);

    const banned =
      /\b(quests?|mentors?|streaks?|behind|critical|dawn|telemetry|protocol|heuristic|cognitive|variance|trajectory|baseline|calibration|algorithm(?:ic)?|margin|cadence|correlation|retrospective|diagnostic|execution|occurrences?|compliance|deficit|surplus|optimal|xp|mana|level|rank)\b/i;

    for (const g of guidance) {
      assert.ok(g.caveat && g.caveat.length > 0, `Guidance ${g.id} must include room-for-error caveat`);
      assert.ok(g.confidence && g.evidenceTier, `Guidance ${g.id} must include confidence & evidenceTier`);
      for (const field of [g.text, g.nextStep, g.caveat, g.experiment]) {
        if (field) assert.doesNotMatch(field, banned, `Banned word in guidance(${g.id}): ${field}`);
      }
    }
    for (const ins of insights) {
      assert.ok(ins.caveat && ins.caveat.length > 0, `Insight ${ins.id} must include room-for-error caveat`);
      assert.ok(ins.confidence && ins.evidenceTier, `Insight ${ins.id} must include confidence & evidenceTier`);
      for (const field of [
        ins.categoryLabel,
        ins.observation,
        ins.evidence,
        ins.adjustment,
        ins.caveat,
        ins.experiment,
      ]) {
        if (field) assert.doesNotMatch(field, banned, `Banned word in insight(${ins.id}): ${field}`);
      }
    }
  });
});

test("Review Hardening: Unspawned Recurring Days, Timezone Alignment & Confound Fixes", async (t) => {
  await t.test("Bug 7 fix: unopened weekend days on a Daily [0..6] routine reconstruct missed occurrences across summary, insights, guidance, and rebalance", () => {
    const quests: Quest[] = [];
    const completions: CompletionRow[] = [];
    // User completes Daily [0..6] routine Mon-Fri across 3 weeks (Dec 1-4, Dec 7-11, Dec 14-18)
    // and NEVER opens the app on Sat/Sun (Dec 5-6, Dec 12-13, Dec 19-20) -> 0 quest rows exist on Sat/Sun!
    const weekdayDates = [
      "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04",
      "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11",
      "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18",
    ];
    for (const day of weekdayDates) {
      const id = `mob-${day}`;
      quests.push(makeQuest({
        id,
        title: "Morning stretch",
        role: "routine",
        seriesId: "s-mob",
        recurrenceDays: [0, 1, 2, 3, 4, 5, 6],
        createdAt: `${day}T08:00:00Z`,
      }));
      completions.push(makeCompletion(id, day));
    }
    const hydrated = hydrateQuestsWithCompletions(quests, completions);
    const opts = {
      timezone: "UTC",
      todayStr: "2026-12-21",
      completions,
    };

    const summary = computeGuideSummary(hydrated, opts);
    assert.equal(summary.completed, 14);
    assert.equal(summary.missed, 6, "Must synthesize the 6 unopened Sat/Sun occurrences");
    assert.equal(summary.rate, 70);

    const insights = deriveInsights(hydrated, opts);
    const split = insights.find((i) => i.id === "weekday-weekend-split");
    assert.ok(split, "Expected weekday-weekend-split on unopened weekends");
    assert.match(split.observation, /100%.*0%/i);

    const guidance = deriveGuidance(hydrated, "UTC", opts);
    assert.ok(guidance.some((g) => g.id === "weekday-miss-pattern"));
    assert.ok(guidance.some((g) => g.id === "recovery-after-miss"));

    const proposal = computeRebalanceProposal(hydrated, "UTC", opts);
    assert.ok(proposal !== null);
    assert.equal(proposal.actionMode, "trim");
    assert.ok(proposal.fromDayLabel === "Sun" || proposal.fromDayLabel === "Sat");
  });

  await t.test("Blackout confound guard: 10-day vacation blackout surfaces off-baseline-stretch without falsely blaming Daily routine or firing recovery-after-miss", () => {
    const quests: Quest[] = [];
    const completions: CompletionRow[] = [];
    // Active 100% Dec 1..5 on both Focus & Daily routine, then 10-day unopened trip Dec 6..15, return Dec 16
    for (const day of ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-16"]) {
      const fId = `f-${day}`;
      const rId = `r-${day}`;
      quests.push(makeQuest({ id: fId, title: "Core Build", role: "focus", createdAt: `${day}T09:00:00Z` }));
      quests.push(makeQuest({ id: rId, title: "10m walk", role: "routine", seriesId: "s-walk", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], createdAt: `${day}T09:00:00Z` }));
      completions.push(makeCompletion(fId, day));
      completions.push(makeCompletion(rId, day));
    }
    const hydrated = hydrateQuestsWithCompletions(quests, completions);
    const feed = deriveGuideFeed(hydrated, "UTC", {
      todayStr: "2026-12-17",
      completions,
    });
    assert.equal(feed.hero?.id, "off-baseline-stretch");
    assert.equal(feed.all.some((i) => i.id === "drag-routine"), false);
    assert.equal(feed.all.some((i) => i.id === "series-reliability"), false);
    assert.equal(feed.all.some((i) => i.id === "recovery-after-miss"), false);
  });

  await t.test("Historical schedule preservation: expanding Weekdays [1..5] to Daily [0..6] later does not fabricate past Saturday misses", () => {
    const quests: Quest[] = [];
    const completions: CompletionRow[] = [];
    for (const day of ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"]) {
      const id = `wk-${day}`;
      quests.push(makeQuest({ id, title: "Read", seriesId: "s-read", recurrenceDays: [1, 2, 3, 4, 5], createdAt: `${day}T09:00:00Z` }));
      completions.push(makeCompletion(id, day));
    }
    // User expands schedule on Dec 14 to Daily [0..6]
    quests.push(makeQuest({ id: "wk-2026-12-14", title: "Read", seriesId: "s-read", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], createdAt: "2026-12-14T09:00:00Z" }));
    completions.push(makeCompletion("wk-2026-12-14", "2026-12-14"));

    const summary = computeGuideSummary(hydrateQuestsWithCompletions(quests, completions), {
      timezone: "UTC",
      todayStr: "2026-12-15",
      completions,
    });
    assert.equal(summary.completed, 10);
    assert.equal(summary.missed, 0);
  });

  await t.test("Timezone local-noon anchor keeps Pacific/Auckland (UTC+13) and Asia/Tokyo (UTC+9) aligned with todayStr", () => {
    const quests: Quest[] = [
      makeQuest({ id: "nz1", title: "Step 1", role: "focus", linkedToGoal: true, completed: true, createdAt: "2026-12-01T00:00:00Z", resolvedAt: "2026-12-01T00:00:00Z" }),
    ];
    const nzBundle = reconstructGuideEvidence(quests, "Pacific/Auckland", {
      todayStr: "2026-12-10",
      startDate: "2026-12-01",
      targetDate: "2027-03-01",
    });
    assert.equal(nzBundle.todayStr, "2026-12-10");
    assert.equal(nzBundle.pace?.elapsedDays, 10);

    const jpBundle = reconstructGuideEvidence(quests, "Asia/Tokyo", {
      todayStr: "2026-12-10",
      startDate: "2026-12-01",
      targetDate: "2027-03-01",
    });
    assert.equal(jpBundle.todayStr, "2026-12-10");
    assert.equal(jpBundle.pace?.elapsedDays, 10);
  });

  await t.test("Launchpad reverse-order guard rejects evening routines completed consistently AFTER Focus", () => {
    const quests: Quest[] = [];
    const completions: CompletionRow[] = [];
    // Days 1-4: Focus at 09:00, Evening wind-down at 21:00; Days 5-7: both missed; Day 6 has another routine done
    for (let i = 1; i <= 4; i++) {
      const day = `2026-12-0${i}`;
      quests.push(makeQuest({ id: `f-${i}`, title: "Core Focus", role: "focus", createdAt: `${day}T08:00:00Z` }));
      quests.push(makeQuest({ id: `ev-${i}`, title: "Evening journal", role: "routine", seriesId: "s-ev", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], createdAt: `${day}T08:00:00Z` }));
      completions.push(makeCompletion(`f-${i}`, day, `${day}T09:00:00Z`));
      completions.push(makeCompletion(`ev-${i}`, day, `${day}T21:00:00Z`));
    }
    for (let i = 5; i <= 7; i++) {
      const day = `2026-12-0${i}`;
      quests.push(makeQuest({ id: `f-${i}`, title: "Core Focus", role: "focus", createdAt: `${day}T08:00:00Z` }));
      quests.push(makeQuest({ id: `ev-${i}`, title: "Evening journal", role: "routine", seriesId: "s-ev", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], createdAt: `${day}T08:00:00Z` }));
    }
    quests.push(makeQuest({ id: "other-6", title: "Tea", role: "routine", createdAt: "2026-12-06T08:00:00Z" }));
    completions.push(makeCompletion("other-6", "2026-12-06", "2026-12-06T12:00:00Z"));

    const insights = deriveInsights(hydrateQuestsWithCompletions(quests, completions), {
      timezone: "UTC",
      todayStr: "2026-12-08",
      completions,
    });
    assert.equal(insights.some((i) => i.id === "launchpad-routine"), false);
  });

  await t.test("Priority Avoidance checks Important when Optional has no avoidance gap", () => {
    const quests: Quest[] = [
      // Essential 25% (1/4)
      makeQuest({ id: "e1", title: "E1", priority: "Essential", completed: true, createdAt: "2026-12-01T09:00:00Z" }),
      makeQuest({ id: "e2", title: "E2", priority: "Essential", createdAt: "2026-12-02T09:00:00Z" }),
      makeQuest({ id: "e3", title: "E3", priority: "Essential", createdAt: "2026-12-03T09:00:00Z" }),
      makeQuest({ id: "e4", title: "E4", priority: "Essential", createdAt: "2026-12-04T09:00:00Z" }),
      // Optional 25% (1/4 - no gap)
      makeQuest({ id: "o1", title: "O1", priority: "Optional", completed: true, createdAt: "2026-12-01T10:00:00Z" }),
      makeQuest({ id: "o2", title: "O2", priority: "Optional", createdAt: "2026-12-02T10:00:00Z" }),
      makeQuest({ id: "o3", title: "O3", priority: "Optional", createdAt: "2026-12-03T10:00:00Z" }),
      makeQuest({ id: "o4", title: "O4", priority: "Optional", createdAt: "2026-12-04T10:00:00Z" }),
      // Important 100% (4/4 - big gap!)
      makeQuest({ id: "i1", title: "I1", priority: "Important", completed: true, createdAt: "2026-12-01T11:00:00Z" }),
      makeQuest({ id: "i2", title: "I2", priority: "Important", completed: true, createdAt: "2026-12-02T11:00:00Z" }),
      makeQuest({ id: "i3", title: "I3", priority: "Important", completed: true, createdAt: "2026-12-03T11:00:00Z" }),
      makeQuest({ id: "i4", title: "I4", priority: "Important", completed: true, createdAt: "2026-12-04T11:00:00Z" }),
    ];
    const insights = deriveInsights(quests, { timezone: "UTC", todayStr: "2026-12-05" });
    const pa = insights.find((i) => i.id === "priority-avoidance");
    assert.ok(pa, "Expected priority-avoidance comparing Important vs Essential");
    assert.match(pa.observation, /Important/i);
  });

  await t.test("Whack-a-mole dismissal guard: dismissing focus-balance suppresses focus-routine-gap & dismissing drag-routine suppresses recurring-friction", () => {
    const quests: Quest[] = [
      makeQuest({ id: "f1", title: "Focus 1", role: "focus", createdAt: "2026-12-01T09:00:00Z" }),
      makeQuest({ id: "f2", title: "Focus 2", role: "focus", createdAt: "2026-12-02T09:00:00Z" }),
      makeQuest({ id: "f3", title: "Focus 3", role: "focus", createdAt: "2026-12-03T09:00:00Z" }),
      makeQuest({ id: "r1", title: "R1", role: "routine", completed: true, createdAt: "2026-12-01T10:00:00Z" }),
      makeQuest({ id: "r2", title: "R2", role: "routine", completed: true, createdAt: "2026-12-02T10:00:00Z" }),
      makeQuest({ id: "r3", title: "R3", role: "routine", completed: true, createdAt: "2026-12-03T10:00:00Z" }),
      makeQuest({ id: "r4", title: "R4", role: "routine", completed: true, createdAt: "2026-12-04T10:00:00Z" }),
    ];
    const feed = deriveGuideFeed(quests, "UTC", {
      todayStr: "2026-12-05",
      dismissedIds: ["focus-balance"],
    });
    assert.equal(
      feed.all.some((x) => x.id === "focus-balance" || x.id === "focus-routine-gap"),
      false,
    );

    const dragQuests: Quest[] = [
      makeQuest({ id: "d1", title: "Hard", seriesId: "s-hard", recurrenceDays: [1, 2, 3, 4], createdAt: "2026-12-07T09:00:00Z" }),
      makeQuest({ id: "d2", title: "Hard", seriesId: "s-hard", recurrenceDays: [1, 2, 3, 4], createdAt: "2026-12-08T09:00:00Z" }),
      makeQuest({ id: "d3", title: "Hard", seriesId: "s-hard", recurrenceDays: [1, 2, 3, 4], createdAt: "2026-12-09T09:00:00Z" }),
      makeQuest({ id: "d4", title: "Hard", seriesId: "s-hard", recurrenceDays: [1, 2, 3, 4], createdAt: "2026-12-10T09:00:00Z" }),
      makeQuest({ id: "g1", title: "Easy", seriesId: "s-easy", recurrenceDays: [1, 2, 3, 4], completed: true, createdAt: "2026-12-07T10:00:00Z" }),
      makeQuest({ id: "g2", title: "Easy", seriesId: "s-easy", recurrenceDays: [1, 2, 3, 4], completed: true, createdAt: "2026-12-08T10:00:00Z" }),
      makeQuest({ id: "g3", title: "Easy", seriesId: "s-easy", recurrenceDays: [1, 2, 3, 4], completed: true, createdAt: "2026-12-09T10:00:00Z" }),
      makeQuest({ id: "g4", title: "Easy", seriesId: "s-easy", recurrenceDays: [1, 2, 3, 4], completed: true, createdAt: "2026-12-10T10:00:00Z" }),
    ];
    const dragInsights = deriveInsights(dragQuests, {
      timezone: "UTC",
      todayStr: "2026-12-11",
      dismissedIds: ["drag-routine"],
    });
    assert.equal(dragInsights.some((i) => i.id === "recurring-friction"), false);
  });

  await t.test("Rebalance requires >=2 distinct calendar days for other-routines fallback and breaks ties by larger sample", () => {
    // 2 different routines completed on ONE SINGLE Saturday (Dec 5) must NOT propose move -> Sat
    const singleSatQuests: Quest[] = [
      makeQuest({ id: "m1", title: "Run", seriesId: "s-run", recurrenceDays: [1, 2, 5], completed: true, createdAt: "2026-11-30T08:00:00Z" }),
      makeQuest({ id: "t1", title: "Run", seriesId: "s-run", recurrenceDays: [1, 2, 5], completed: true, createdAt: "2026-12-01T08:00:00Z" }),
      makeQuest({ id: "f1", title: "Run", seriesId: "s-run", recurrenceDays: [1, 2, 5], createdAt: "2026-12-04T08:00:00Z" }),
      makeQuest({ id: "m2", title: "Run", seriesId: "s-run", recurrenceDays: [1, 2, 5], completed: true, createdAt: "2026-12-07T08:00:00Z" }),
      makeQuest({ id: "t2", title: "Run", seriesId: "s-run", recurrenceDays: [1, 2, 5], completed: true, createdAt: "2026-12-08T08:00:00Z" }),
      makeQuest({ id: "f2", title: "Run", seriesId: "s-run", recurrenceDays: [1, 2, 5], createdAt: "2026-12-11T08:00:00Z" }),
      makeQuest({ id: "sat-a", title: "Other A", seriesId: "s-a", recurrenceDays: [6], completed: true, createdAt: "2026-12-05T09:00:00Z" }),
      makeQuest({ id: "sat-b", title: "Other B", seriesId: "s-b", recurrenceDays: [6], completed: true, createdAt: "2026-12-05T10:00:00Z" }),
    ];
    const prop = computeRebalanceProposal(singleSatQuests, "UTC", { todayStr: "2026-12-12" });
    assert.ok(prop !== null);
    assert.equal(prop.actionMode, "trim", "Single Saturday must fall back to trim, not move");

    // Reserve-Turnaround checks continuous unpaused calendar days (not just weekday-scheduled days)
    const weekdayTurnaroundQuests: Quest[] = [];
    const weekdayTurnaroundCompletions: CompletionRow[] = [];
    // Miss Dec 1..2, do Dec 3 (Thu) & Dec 4 (Fri), skip Dec 5..6 (Sat/Sun on weekday schedule), do Dec 7 (Mon) & Dec 8 (Tue)
    for (const day of ["2026-12-03", "2026-12-04", "2026-12-07", "2026-12-08"]) {
      const id = `wt-${day}`;
      weekdayTurnaroundQuests.push(
        makeQuest({ id, title: "Focus", role: "routine", seriesId: "s-wk", recurrenceDays: [1, 2, 3, 4, 5], linkedToGoal: true, createdAt: `${day}T09:00:00Z` }),
      );
      weekdayTurnaroundCompletions.push(makeCompletion(id, day));
    }
    const wtInsights = deriveInsights(
      hydrateQuestsWithCompletions(weekdayTurnaroundQuests, weekdayTurnaroundCompletions),
      {
        timezone: "UTC",
        todayStr: "2026-12-09",
        nowMs: Date.parse("2026-12-09T12:00:00Z"),
        startDate: "2026-12-01",
        targetDate: "2026-12-31",
        horizonDays: 30,
        completions: weekdayTurnaroundCompletions,
      },
    );
    assert.equal(wtInsights.some((i) => i.id === "reserve-turnaround"), false);

    // Focus experiment evaluates only Focus occurrences rather than mixing easy routines
    const store = createMemoryStorage();
    const expFb = startGuideExperiment(
      "u-exp",
      {
        insightId: "focus-balance",
        title: "Focus first",
        actionCopy: "Start focus before routines",
        startDate: "2026-12-10",
        baselineRate: 0.2,
      },
      "2026-12-10T08:00:00Z",
      store,
    );
    const expBundle = reconstructGuideEvidence(
      [
        makeQuest({ id: "ef1", title: "Focus", role: "focus", createdAt: "2026-12-11T09:00:00Z" }),
        makeQuest({ id: "er1", title: "Routine", role: "routine", completed: true, createdAt: "2026-12-11T10:00:00Z" }),
      ],
      "UTC",
      { todayStr: "2026-12-12" },
    );
    const evals = evaluateGuideExperiments(expFb, expBundle);
    assert.equal(evals[0].total, 1);
    assert.equal(evals[0].completed, 0);
    assert.equal(evals[0].currentRate, 0);
  });

  await t.test("Rebalance targetSeriesId & preferredFromDays preserve full-context other-routines moves and plural weekday names", () => {
    const quests: Quest[] = [
      // Series A has high Mon friction (ranks #1 globally)
      makeQuest({ id: "a-mon1", title: "A", seriesId: "s-a", recurrenceDays: [1, 2, 3], createdAt: "2026-11-30T08:00:00Z" }),
      makeQuest({ id: "a-mon2", title: "A", seriesId: "s-a", recurrenceDays: [1, 2, 3], createdAt: "2026-12-07T08:00:00Z" }),
      makeQuest({ id: "a-tue1", title: "A", seriesId: "s-a", recurrenceDays: [1, 2, 3], completed: true, createdAt: "2026-12-01T08:00:00Z", resolvedAt: "2026-12-01T09:00:00Z" }),
      makeQuest({ id: "a-wed1", title: "A", seriesId: "s-a", recurrenceDays: [1, 2, 3], completed: true, createdAt: "2026-12-02T08:00:00Z", resolvedAt: "2026-12-02T09:00:00Z" }),
      // Series B has Thu misses (0/2) & runs [1, 2, 3, 4]
      makeQuest({ id: "b-thu1", title: "B", seriesId: "s-b", recurrenceDays: [1, 2, 3, 4], createdAt: "2026-12-03T08:00:00Z" }),
      makeQuest({ id: "b-thu2", title: "B", seriesId: "s-b", recurrenceDays: [1, 2, 3, 4], createdAt: "2026-12-10T08:00:00Z" }),
      makeQuest({ id: "b-mon1", title: "B", seriesId: "s-b", recurrenceDays: [1, 2, 3, 4], completed: true, createdAt: "2026-11-30T08:30:00Z", resolvedAt: "2026-11-30T09:00:00Z" }),
      makeQuest({ id: "b-tue1", title: "B", seriesId: "s-b", recurrenceDays: [1, 2, 3, 4], completed: true, createdAt: "2026-12-01T08:30:00Z", resolvedAt: "2026-12-01T09:00:00Z" }),
      // Series C succeeds 100% on 2 Saturdays -> enables other-routines move -> Sat!
      makeQuest({ id: "c-sat1", title: "C", seriesId: "s-c", recurrenceDays: [6], completed: true, createdAt: "2026-12-05T09:00:00Z", resolvedAt: "2026-12-05T10:00:00Z" }),
      makeQuest({ id: "c-sat2", title: "C", seriesId: "s-c", recurrenceDays: [6], completed: true, createdAt: "2026-12-12T09:00:00Z", resolvedAt: "2026-12-12T10:00:00Z" }),
    ];

    const targeted = computeRebalanceProposal(quests, "UTC", {
      todayStr: "2026-12-13",
      targetSeriesId: "s-b",
    });
    assert.ok(targeted !== null);
    assert.equal(targeted.seriesId, "s-b");
    assert.equal(targeted.actionMode, "move");
    assert.equal(targeted.fromDayLabel, "Thu");
    assert.equal(targeted.toDayLabel, "Sat");
    assert.equal(targeted.toDaySource, "other-routines");
    assert.match(targeted.caveat ?? "", /Thursdays/);
    assert.doesNotMatch(targeted.caveat ?? "", /\bThus\b/);

    const byWeekday = computeRebalanceProposal(quests, "UTC", {
      todayStr: "2026-12-13",
      preferredFromDays: [4],
    });
    assert.ok(byWeekday !== null);
    assert.equal(byWeekday.seriesId, "s-b");
    assert.equal(byWeekday.fromDayLabel, "Thu");
  });
});

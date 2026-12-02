import "./setup.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { deriveGuidance } from "../guidance";
import { deriveInsights } from "../insights";
import { computeRebalanceProposal } from "../rebalance";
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

test("Enhanced Mentor Engine Userbase Coverage", async (t) => {
  await t.test("Day 1-3 Cold Start user with active onboarding tasks receives immediate baseline guidance", () => {
    const quests: Quest[] = [
      makeQuest({ id: "q1", title: "Ship MVP", role: "focus" }),
      makeQuest({ id: "q2", title: "90m distraction-free build", role: "routine" }),
      makeQuest({ id: "q3", title: "Ship one clean commit", role: "routine" }),
    ];
    const guidance = deriveGuidance(quests, "Asia/Kolkata");
    assert.ok(guidance.some((g) => g.id === "early-baseline"));
    const baseline = guidance.find((g) => g.id === "early-baseline")!;
    assert.match(baseline.text, /main focus/i);
    assert.doesNotMatch(baseline.text, /\bquests?\b/i);
  });

  await t.test("Consistent high-performing user receives buffer margin, peak day, and steady pace insights", () => {
    // 8 completed tasks across Mon/Tue/Wed with steady high completion
    const dates = [
      "2026-11-16T09:00:00.000Z", // Mon
      "2026-11-16T10:00:00.000Z", // Mon
      "2026-11-17T09:00:00.000Z", // Tue
      "2026-11-17T10:00:00.000Z", // Tue
      "2026-11-18T09:00:00.000Z", // Wed
      "2026-11-18T10:00:00.000Z", // Wed
      "2026-11-23T09:00:00.000Z", // Mon
      "2026-11-24T09:00:00.000Z", // Tue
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
      })
    );
    const nowMs = new Date("2026-11-25T12:00:00.000Z").getTime();
    const guidance = deriveGuidance(quests, "UTC", {
      primaryGoal: "Master Systems",
      targetDate: "2027-02-15",
      nowMs,
    });
    const insights = deriveInsights(quests);

    assert.ok(guidance.some((g) => g.id === "buffer-margin"));
    assert.ok(guidance.some((g) => g.id === "peak-execution-day"));
    assert.ok(insights.some((i) => i.id === "cadence-stability"));
    assert.ok(insights.some((i) => i.id === "follow-through"));
  });

  await t.test("Routine-heavy / Focus-avoidant user triggers focus-routine-gap and focus-balance", () => {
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

    assert.ok(guidance.some((g) => g.id === "focus-routine-gap"));
    assert.ok(insights.some((i) => i.id === "focus-balance"));
  });

  await t.test("Daily onboarding routine [0..6] missing on Sunday produces a trim rebalance proposal", () => {
    const dailyDays = [0, 1, 2, 3, 4, 5, 6];
    const quests: Quest[] = [
      // Mon-Wed completed reliably
      makeQuest({
        id: "d1",
        title: "Daily Study",
        seriesId: "s-daily",
        recurrenceDays: dailyDays,
        completed: true,
        createdAt: "2026-11-16T09:00:00.000Z", // Mon
        resolvedAt: "2026-11-16T09:00:00.000Z",
      }),
      makeQuest({
        id: "d2",
        title: "Daily Study",
        seriesId: "s-daily",
        recurrenceDays: dailyDays,
        completed: true,
        createdAt: "2026-11-17T09:00:00.000Z", // Tue
        resolvedAt: "2026-11-17T09:00:00.000Z",
      }),
      // Two Sundays failed
      makeQuest({
        id: "d3",
        title: "Daily Study",
        seriesId: "s-daily",
        recurrenceDays: dailyDays,
        failed: true,
        createdAt: "2026-11-15T09:00:00.000Z", // Sun
        resolvedAt: "2026-11-15T09:00:00.000Z",
      }),
      makeQuest({
        id: "d4",
        title: "Daily Study",
        seriesId: "s-daily",
        recurrenceDays: dailyDays,
        failed: true,
        createdAt: "2026-11-22T09:00:00.000Z", // Sun
        resolvedAt: "2026-11-22T09:00:00.000Z",
      }),
    ];

    const proposal = computeRebalanceProposal(quests, "UTC");
    assert.ok(proposal !== null);
    assert.equal(proposal.actionMode, "trim");
    assert.equal(proposal.fromDayLabel, "Sun");
  });

  await t.test("Returning stalled user after >= 3 inactive days receives reentry-cadence guidance", () => {
    const quests: Quest[] = [
      makeQuest({
        id: "old1",
        title: "Prior Task",
        completed: true,
        createdAt: "2026-11-10T10:00:00.000Z",
        resolvedAt: "2026-11-10T10:00:00.000Z",
      }),
    ];
    const nowMs = new Date("2026-11-15T10:00:00.000Z").getTime(); // 5 days later
    const guidance = deriveGuidance(quests, "UTC", { nowMs });
    assert.ok(guidance.some((g) => g.id === "reentry-cadence"));
  });

  await t.test("No generated guidance or insight copy ever contains banned 'quest/quests' terminology", () => {
    const mixedQuests: Quest[] = [
      makeQuest({ id: "m1", title: "Task A", role: "focus", failed: true, linkedToGoal: true, createdAt: "2026-11-01T10:00:00.000Z", resolvedAt: "2026-11-01T10:00:00.000Z" }),
      makeQuest({ id: "m2", title: "Task B", role: "focus", failed: true, linkedToGoal: true, createdAt: "2026-11-02T10:00:00.000Z", resolvedAt: "2026-11-02T10:00:00.000Z" }),
      makeQuest({ id: "m3", title: "Task C", role: "focus", failed: true, linkedToGoal: true, createdAt: "2026-11-03T10:00:00.000Z", resolvedAt: "2026-11-03T10:00:00.000Z" }),
      makeQuest({ id: "m4", title: "Task D", role: "routine", completed: true, linkedToGoal: false, createdAt: "2026-11-04T10:00:00.000Z", resolvedAt: "2026-11-04T10:00:00.000Z" }),
      makeQuest({ id: "m5", title: "Task E", role: "routine", completed: true, linkedToGoal: false, createdAt: "2026-11-05T10:00:00.000Z", resolvedAt: "2026-11-05T10:00:00.000Z" }),
      makeQuest({ id: "m6", title: "Task F", role: "routine", completed: true, linkedToGoal: false, createdAt: "2026-11-06T10:00:00.000Z", resolvedAt: "2026-11-06T10:00:00.000Z" }),
    ];
    const gTexts = deriveGuidance(mixedQuests, "UTC").map((g) => g.text);
    const iTexts = deriveInsights(mixedQuests).flatMap((i) => [
      i.observation,
      i.evidence,
      i.interpretation || "",
      i.adjustment || "",
    ]);
    for (const line of [...gTexts, ...iTexts]) {
      assert.doesNotMatch(line, /\bquests?\b/i, `Found banned term in: ${line}`);
    }
  });
});

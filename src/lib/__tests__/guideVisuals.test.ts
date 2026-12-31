import "./setup.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { deriveGuideFeed } from "../guidance";
import { reconstructGuideEvidence } from "../guideEvidence";
import { buildGuideVisualSpec } from "../guideVisuals";
import type { Quest } from "@/types/quest";

function makeQuest(overrides: Partial<Quest> & { id: string; title: string }): Quest {
  return {
    priority: "Essential",
    role: "routine",
    timeFrame: "Today",
    linkedToGoal: true,
    completed: false,
    failed: false,
    createdAt: "2026-12-01T08:00:00.000Z",
    ...overrides,
  };
}

test("Guide Visuals maps insights into concise headlines, badges, and data diagrams", async (t) => {
  await t.test("Day 1-3 cold start produces concise starter visual without prose bloat", () => {
    const quests: Quest[] = [
      makeQuest({ id: "q1", title: "Ship MVP", role: "focus" }),
      makeQuest({ id: "q2", title: "Read 15m", role: "routine" }),
    ];
    const bundle = reconstructGuideEvidence(quests, "UTC");
    const feed = deriveGuideFeed(quests, "UTC");
    assert.ok(feed.hero);
    const spec = buildGuideVisualSpec(feed.hero, bundle);
    assert.equal(spec.diagram.kind, "starter");
    assert.ok(spec.headline.length <= 40);
    assert.doesNotMatch(`${spec.headline} ${spec.actionLine}`, /\bquests?\b/i);
  });

  await t.test("Weekday vs weekend split yields 7-bar weekday diagram and short headline", () => {
    const quests: Quest[] = [
      // Weekdays Mon-Fri (all completed)
      makeQuest({ id: "w1", title: "Daily drill", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], completed: true, createdAt: "2026-12-07T08:00:00Z", resolvedAt: "2026-12-07T10:00:00Z" }),
      makeQuest({ id: "w2", title: "Daily drill", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], completed: true, createdAt: "2026-12-08T08:00:00Z", resolvedAt: "2026-12-08T10:00:00Z" }),
      makeQuest({ id: "w3", title: "Daily drill", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], completed: true, createdAt: "2026-12-09T08:00:00Z", resolvedAt: "2026-12-09T10:00:00Z" }),
      makeQuest({ id: "w4", title: "Daily drill", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], completed: true, createdAt: "2026-12-10T08:00:00Z", resolvedAt: "2026-12-10T10:00:00Z" }),
      makeQuest({ id: "w5", title: "Daily drill", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], completed: true, createdAt: "2026-12-11T08:00:00Z", resolvedAt: "2026-12-11T10:00:00Z" }),
      // Weekends Sat-Sun (all missed)
      makeQuest({ id: "e1", title: "Daily drill", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], failed: true, createdAt: "2026-12-05T08:00:00Z" }),
      makeQuest({ id: "e2", title: "Daily drill", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], failed: true, createdAt: "2026-12-06T08:00:00Z" }),
      makeQuest({ id: "e3", title: "Daily drill", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], failed: true, createdAt: "2026-12-12T08:00:00Z" }),
      makeQuest({ id: "e4", title: "Daily drill", seriesId: "s1", recurrenceDays: [0, 1, 2, 3, 4, 5, 6], failed: true, createdAt: "2026-12-13T08:00:00Z" }),
    ];
    const nowMs = Date.parse("2026-12-14T12:00:00Z");
    const opts = { timezone: "UTC", todayStr: "2026-12-14", nowMs };
    const bundle = reconstructGuideEvidence(quests, "UTC", opts);
    const feed = deriveGuideFeed(quests, "UTC", opts);
    const splitItem = feed.all.find((x) => x.id === "weekday-weekend-split");
    assert.ok(splitItem);
    const spec = buildGuideVisualSpec(splitItem, bundle);
    assert.equal(spec.diagram.kind, "weekdays");
    assert.equal(spec.diagram.days.length, 7);
    assert.equal(spec.headline, "Weekdays are steadier");
    assert.match(spec.metricBadge, /100% vs 0%/);
  });

  await t.test("Focus vs routine crowding yields 2-bar split and all-green-no-goal yields dual-dots matrix", () => {
    const quests: Quest[] = [
      makeQuest({ id: "f1", title: "Main project", role: "focus", linkedToGoal: true, failed: true, createdAt: "2026-12-10T08:00:00Z" }),
      makeQuest({ id: "f2", title: "Main project", role: "focus", linkedToGoal: true, failed: true, createdAt: "2026-12-11T08:00:00Z" }),
      makeQuest({ id: "r1", title: "Stretch", role: "routine", linkedToGoal: false, completed: true, createdAt: "2026-12-10T08:00:00Z", resolvedAt: "2026-12-10T09:00:00Z" }),
      makeQuest({ id: "r2", title: "Hydrate", role: "routine", linkedToGoal: false, completed: true, createdAt: "2026-12-10T08:00:00Z", resolvedAt: "2026-12-10T09:30:00Z" }),
      makeQuest({ id: "r3", title: "Stretch", role: "routine", linkedToGoal: false, completed: true, createdAt: "2026-12-11T08:00:00Z", resolvedAt: "2026-12-11T09:00:00Z" }),
      makeQuest({ id: "r4", title: "Hydrate", role: "routine", linkedToGoal: false, completed: true, createdAt: "2026-12-11T08:00:00Z", resolvedAt: "2026-12-11T09:30:00Z" }),
      makeQuest({ id: "r5", title: "Stretch", role: "routine", linkedToGoal: false, completed: true, createdAt: "2026-12-12T08:00:00Z", resolvedAt: "2026-12-12T09:00:00Z" }),
      makeQuest({ id: "r6", title: "Stretch", role: "routine", linkedToGoal: false, completed: true, createdAt: "2026-12-13T08:00:00Z", resolvedAt: "2026-12-13T09:00:00Z" }),
      makeQuest({ id: "r7", title: "Stretch", role: "routine", linkedToGoal: false, completed: true, createdAt: "2026-12-14T08:00:00Z", resolvedAt: "2026-12-14T09:00:00Z" }),
    ];
    const nowMs = Date.parse("2026-12-15T12:00:00Z");
    const opts = { primaryGoal: "Launch app", timezone: "UTC", todayStr: "2026-12-15", nowMs };
    const bundle = reconstructGuideEvidence(quests, "UTC", opts);
    const feed = deriveGuideFeed(quests, "UTC", opts);

    const focusItem = feed.all.find((x) => x.id === "focus-balance");
    assert.ok(focusItem);
    const focusSpec = buildGuideVisualSpec(focusItem, bundle);
    assert.equal(focusSpec.diagram.kind, "bars");
    assert.equal(focusSpec.diagram.rows.length, 2);

    const goalGapItem = feed.all.find((x) => x.id === "all-green-no-goal");
    assert.ok(goalGapItem);
    const goalGapSpec = buildGuideVisualSpec(goalGapItem, bundle);
    assert.equal(goalGapSpec.diagram.kind, "dual-dots");
    assert.ok(goalGapSpec.diagram.days.length >= 3);
  });
});

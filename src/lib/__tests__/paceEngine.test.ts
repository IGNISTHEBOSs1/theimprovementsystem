import "./setup.ts";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DAILY_UNIT_CAP,
  addDaysToDateKey,
  computeGoalPace,
  diffCalendarDays,
  formatDateKey,
  resolveGoalDates,
  toLocalDateKey,
  type CompletionEvent,
} from "../paceEngine.ts";
import vectorsFile from "../paceEngine.vectors.json" with { type: "json" };
import { deriveJourneyPaceDetails } from "../trajectory.ts";
import { deriveGuidance } from "../guidance.ts";

describe("Phase A Pace Engine — Logic Tests a-n", () => {
  const START = "2026-01-01";
  const TARGET_90 = "2026-04-01"; // 90 days from 2026-01-01 (H=90, B=9)
  const TZ = "UTC";

  it("enforces pure function purity: zero Date.now() or clock calls inside paceEngine.ts", () => {
    const raw = fs.readFileSync(path.resolve(process.cwd(), "src/lib/paceEngine.ts"), "utf8");
    const codeOnly = raw.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    assert.equal(/\bDate\.now\s*\(/.test(codeOnly), false, "paceEngine.ts must not call Date.now()");
    assert.equal(/\bnew\s+Date\s*\(\s*\)/.test(codeOnly), false, "paceEngine.ts must not call new Date()");
  });

  it("a) 4 perfect days -> never 'behind', buffer 9/9", () => {
    const events: CompletionEvent[] = [0, 1, 2, 3].map((offset) => ({
      questId: `q-${offset}`,
      dayKey: addDaysToDateKey(START, offset),
      units: 1,
    }));
    const now = new Date("2026-01-05T12:00:00Z"); // Day 5: expectedClosed = 4

    const res = computeGoalPace({
      startDate: START,
      targetDate: TARGET_90,
      timezone: TZ,
      completionEvents: events,
      now,
    });

    assert.ok(res);
    assert.notEqual(res.paceStatus, "behind");
    assert.equal(res.paceStatus, "nominal");
    assert.equal(res.bufferDaysTotal, 9);
    assert.equal(res.bufferDaysRemaining, 9);
    assert.equal(res.usingBuffer, false);
  });

  it("b) day 10, one missed day -> buffer 8/9, nominal, usingBuffer, finish date unchanged", () => {
    const events: CompletionEvent[] = [0, 1, 2, 3, 5, 6, 7, 8].map((offset) => ({
      questId: `q-${offset}`,
      dayKey: addDaysToDateKey(START, offset),
      units: 1,
    }));
    const now = new Date("2026-01-10T12:00:00Z"); // Day 10: expectedClosed = 9

    const res = computeGoalPace({
      startDate: START,
      targetDate: TARGET_90,
      timezone: TZ,
      completionEvents: events,
      now,
    });

    assert.ok(res);
    assert.equal(res.bufferDaysTotal, 9);
    assert.equal(res.bufferDaysRemaining, 8);
    assert.equal(res.paceStatus, "nominal");
    assert.equal(res.usingBuffer, true);
    assert.equal(res.horizonExtensionDays, 0);
    assert.equal(res.targetDateFormatted, formatDateKey(TARGET_90));
    assert.equal(res.projectedFinishDateFormatted, formatDateKey(TARGET_90));
  });

  it("c) 12 missed days -> buffer 0, overflow 3, finish +3 days, 'behind'", () => {
    const now = new Date("2026-01-13T12:00:00Z"); // Day 13: expectedClosed = 12, done = 0
    const res = computeGoalPace({
      startDate: START,
      targetDate: TARGET_90,
      timezone: TZ,
      completionEvents: [],
      now,
    });

    assert.ok(res);
    assert.equal(res.bufferDaysRemaining, 0);
    assert.equal(res.horizonExtensionDays, 3);
    assert.equal(res.targetDateFormatted, formatDateKey(addDaysToDateKey(TARGET_90, 3)));
    assert.equal(res.projectedFinishDateFormatted, formatDateKey(addDaysToDateKey(TARGET_90, 3)));
    assert.equal(res.paceStatus, "behind");

    // Rule 11: user-facing copy must never contain internal status names "behind" or "critical"
    const ui = deriveJourneyPaceDetails(res);
    assert.equal(/\b(behind|critical)\b/i.test(ui.label), false);
    assert.equal(/\b(behind|critical)\b/i.test(ui.badgeLabel), false);
    assert.equal(/\b(behind|critical)\b/i.test(ui.explanation), false);

    const msgs = deriveGuidance(
      Array.from({ length: 5 }, (_, i) => ({
        id: `q-${i}`,
        title: `Task ${i}`,
        priority: "Essential" as const,
        role: "focus" as const,
        timeFrame: "Today",
        completed: true,
        failed: false,
        linkedToGoal: true,
        goalName: "Goal",
        createdAt: "2026-01-01T10:00:00Z",
        resolvedAt: "2026-01-01T10:00:00Z",
      })),
      TZ,
      {
        primaryGoal: "Goal",
        startDate: START,
        targetDate: TARGET_90,
        horizonDays: 90,
        nowMs: now.getTime(),
      },
    );
    for (const msg of msgs) {
      assert.equal(/\b(behind|critical)\b/i.test(msg.text), false);
      assert.equal(/\b(behind|critical)\b/i.test(msg.nextStep), false);
    }
  });

  it("d) miss 3 days, even with multiple tasks on Day 4 -> counts 1 day step for Day 4, buffer drains by 3 to 6/9", () => {
    const events: CompletionEvent[] = [1, 2, 3].map((idx) => ({
      questId: `catchup-${idx}`,
      dayKey: "2026-01-04",
      units: 1,
    }));
    const now = new Date("2026-01-04T20:00:00Z"); // expectedClosed = 3 (Jan 1..3 missed), today completed = 1

    const res = computeGoalPace({
      startDate: START,
      targetDate: TARGET_90,
      timezone: TZ,
      completionEvents: events,
      now,
    });

    assert.ok(res);
    assert.equal(res.completedGoalQuests, 1);
    assert.equal(res.failedGoalQuests, 3);
    assert.equal(res.bufferDaysRemaining, 6);
    assert.equal(res.usingBuffer, true);
  });

  it("e) no target date -> same persisted targetDate on day 1 and day 30; elapsedDays 1 vs 30", () => {
    const resolved = resolveGoalDates({
      startDate: START,
      targetDate: null,
      horizonDays: 90,
      fallbackStartDate: START,
      timezone: TZ,
    });
    assert.equal(resolved.targetKey, TARGET_90);

    const day1 = computeGoalPace({
      startDate: START,
      targetDate: null,
      timezone: TZ,
      completionEvents: [],
      now: new Date("2026-01-01T10:00:00Z"),
    });
    const day30 = computeGoalPace({
      startDate: START,
      targetDate: null,
      timezone: TZ,
      completionEvents: [],
      now: new Date("2026-01-30T10:00:00Z"),
    });

    assert.ok(day1 && day30);
    assert.equal(day1.targetDate, TARGET_90);
    assert.equal(day30.targetDate, TARGET_90);
    assert.equal(day1.elapsedDays, 1);
    assert.equal(day30.elapsedDays, 30);
  });

  it("f) targetDate 30 days out, no horizon arg -> H=30, requiredDailyPace 1", () => {
    const target30 = addDaysToDateKey(START, 30);
    const res = computeGoalPace({
      startDate: START,
      targetDate: target30,
      timezone: TZ,
      completionEvents: [],
      now: new Date("2026-01-01T09:00:00Z"),
    });

    assert.ok(res);
    assert.equal(res.targetCycleQuests, 30);
    assert.equal(res.bufferDaysTotal, 3);
    assert.equal(res.requiredDailyPace, 1);
  });

  it("g) completion at 23:50 local counts on that local day; DST boundary day counts once", () => {
    const nyTz = "America/New_York";
    const startNy = "2026-03-01";
    const targetNy = addDaysToDateKey(startNy, 90);
    const lateCompletionUtc = "2026-03-09T03:50:00.000Z"; // 2026-03-08 23:50 EDT

    assert.equal(toLocalDateKey(lateCompletionUtc, nyTz), "2026-03-08");
    assert.equal(diffCalendarDays(startNy, "2026-03-09"), 8);

    const res = computeGoalPace({
      startDate: startNy,
      targetDate: targetNy,
      timezone: nyTz,
      completionEvents: [
        ...[0, 1, 2, 3, 4, 5, 6].map((offset) => ({
          questId: `ny-${offset}`,
          dayKey: addDaysToDateKey(startNy, offset),
        })),
        {
          questId: "ny-dst",
          completedAt: lateCompletionUtc,
        },
      ],
      now: new Date("2026-03-09T16:00:00.000Z"),
    });

    assert.ok(res);
    assert.equal(res.completedGoalQuests, 8);
    assert.equal(res.bufferDaysRemaining, 9);
    assert.equal(res.usingBuffer, false);
  });

  it("h) 5 days of no app opens -> buffer drops by 5 with no failed marks", () => {
    const res = computeGoalPace({
      startDate: START,
      targetDate: TARGET_90,
      timezone: TZ,
      completionEvents: [],
      now: new Date("2026-01-06T12:00:00Z"),
    });

    assert.ok(res);
    assert.equal(res.failedGoalQuests, 5);
    assert.equal(res.bufferDaysRemaining, 4);
    assert.equal(res.usingBuffer, true);
    assert.equal(res.paceStatus, "nominal");
  });

  it("i) today unfinished at 11pm -> not a miss", () => {
    const day1Late = computeGoalPace({
      startDate: START,
      targetDate: TARGET_90,
      timezone: TZ,
      completionEvents: [],
      now: new Date("2026-01-01T23:00:00Z"),
    });
    assert.ok(day1Late);
    assert.equal(day1Late.bufferDaysRemaining, 9);
    assert.equal(day1Late.paceStatus, "establishing");

    const day2Late = computeGoalPace({
      startDate: START,
      targetDate: TARGET_90,
      timezone: TZ,
      completionEvents: [{ questId: "q1", dayKey: START }],
      now: new Date("2026-01-02T23:00:00Z"),
    });
    assert.ok(day2Late);
    assert.equal(day2Late.bufferDaysRemaining, 9);
    assert.equal(day2Late.usingBuffer, false);
  });

  it("j) 5 tasks in one day -> counts as 1 day step (DAILY_UNIT_CAP = 1) so routines cannot mask missed days", () => {
    assert.equal(DAILY_UNIT_CAP, 1);
    const events: CompletionEvent[] = [1, 2, 3, 4, 5].map((i) => ({
      questId: `task-${i}`,
      dayKey: START,
    }));
    const res = computeGoalPace({
      startDate: START,
      targetDate: TARGET_90,
      timezone: TZ,
      completionEvents: events,
      now: new Date("2026-01-03T12:00:00Z"), // Jan 1 completed, Jan 2 missed
    });

    assert.ok(res);
    assert.equal(res.completedGoalQuests, 1);
    assert.equal(res.bufferDaysRemaining, 8); // Miss Day 2 drains buffer 9 -> 8
  });

  it("k) same completion event delivered 3 times -> counts once", () => {
    const duplicate = { questId: "focus-1", dayKey: START, units: 1 };
    const res = computeGoalPace({
      startDate: START,
      targetDate: TARGET_90,
      timezone: TZ,
      completionEvents: [duplicate, { ...duplicate }, { ...duplicate }],
      now: new Date("2026-01-02T12:00:00Z"),
    });

    assert.ok(res);
    assert.equal(res.completedGoalQuests, 1);
  });

  it("l) 3 offline completions queued then synced -> counted once each", () => {
    const offlineEvents: CompletionEvent[] = [
      { questId: "q1", completedAt: "2026-01-01T08:00:00Z" },
      { questId: "q2", completedAt: "2026-01-02T09:30:00Z" },
      { questId: "q3", completedAt: "2026-01-03T18:15:00Z" },
    ];
    const res = computeGoalPace({
      startDate: START,
      targetDate: TARGET_90,
      timezone: TZ,
      completionEvents: offlineEvents,
      now: new Date("2026-01-04T12:00:00Z"),
    });

    assert.ok(res);
    assert.equal(res.completedGoalQuests, 3);
    assert.equal(res.bufferDaysRemaining, 9);
  });

  it("m) widget completion replayed after a failed acknowledgement -> counts once", () => {
    const widgetReplay = { questId: "widget-task-9", completedAt: "2026-01-02T07:45:00Z" };
    const res = computeGoalPace({
      startDate: START,
      targetDate: TARGET_90,
      timezone: TZ,
      completionEvents: [widgetReplay, { ...widgetReplay }],
      now: new Date("2026-01-03T12:00:00Z"),
    });

    assert.ok(res);
    assert.equal(res.completedGoalQuests, 1);
  });

  it("n) undo within 5 seconds -> completion removed, buffer and finish date restored", () => {
    const now = new Date("2026-01-13T12:00:00Z"); // Jan 1..Jan 12 closed (12 days)
    // 2 completed days (Jan 10, Jan 11) -> 10 missed -> buffer 0, overflow 1 (+1d)
    const baseEvents: CompletionEvent[] = [
      { questId: "c1", dayKey: "2026-01-10" },
      { questId: "c2", dayKey: "2026-01-11" },
    ];
    const before = computeGoalPace({
      startDate: START,
      targetDate: TARGET_90,
      timezone: TZ,
      completionEvents: baseEvents,
      now,
    });
    // Add completion for Jan 12 -> 3 completed days -> 9 missed -> buffer 0, overflow 0
    const withNewCompletion = computeGoalPace({
      startDate: START,
      targetDate: TARGET_90,
      timezone: TZ,
      completionEvents: [...baseEvents, { questId: "c3", dayKey: "2026-01-12" }],
      now,
    });
    const afterUndo = computeGoalPace({
      startDate: START,
      targetDate: TARGET_90,
      timezone: TZ,
      completionEvents: [
        ...baseEvents,
        { questId: "c3", dayKey: "2026-01-12", cancelledAt: "2026-01-13T12:00:04Z" },
      ],
      now,
    });

    assert.ok(before && withNewCompletion && afterUndo);
    assert.equal(before.horizonExtensionDays, 1);
    assert.equal(withNewCompletion.horizonExtensionDays, 0);
    assert.equal(withNewCompletion.targetDateFormatted, formatDateKey(TARGET_90));
    assert.deepEqual(afterUndo, before);
  });

  it("pause periods exclude paused calendar days from expectedClosed without burning buffer", () => {
    const now = new Date("2026-01-11T12:00:00Z");
    const events: CompletionEvent[] = [0, 1, 2, 3, 4].map((offset) => ({
      questId: `q-${offset}`,
      dayKey: addDaysToDateKey(START, offset),
    }));
    const res = computeGoalPace({
      startDate: START,
      targetDate: TARGET_90,
      timezone: TZ,
      completionEvents: events,
      pausePeriods: [{ startDate: "2026-01-06", endDate: "2026-01-10" }],
      now,
    });

    assert.ok(res);
    assert.equal(res.bufferDaysRemaining, 9);
    assert.equal(res.usingBuffer, false);
    assert.equal(res.paceStatus, "nominal");
  });

  it("Rule 12 shared client/server vectors agree bit-for-bit", () => {
    for (const vec of vectorsFile.vectors) {
      const actual = computeGoalPace(vec.input);
      assert.ok(actual, `Vector ${vec.name} returned null`);
      for (const [k, v] of Object.entries(vec.expected)) {
        assert.equal(
          actual[k as keyof typeof actual],
          v,
          `Vector ${vec.name} mismatch on ${k}`,
        );
      }
    }
  });
});

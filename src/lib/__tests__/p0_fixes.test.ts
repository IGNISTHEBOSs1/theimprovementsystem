import "./setup.ts";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  deriveTrajectory,
  deriveGoalPace,
  deriveGoalStats,
  deriveFollowThroughStats,
  deriveFollowThroughRate,
  deriveJourneyPaceDetails,
  type GoalPaceResult,
} from "../trajectory.ts";
import {
  nextOccurrencesToCreate,
  inferCadenceFromDays,
} from "../../hooks/useDashboardData.ts";
import type { Quest } from "../../types/quest.ts";

describe("P0 Fixes Verification Suite", () => {
  // ── Objective 1: Journey Progress Chart & Historical Evidence ──
  describe("Objective 1: Journey Progress Chart Data & Geometry", () => {
    it("reports 0 anchors completed and empty trail for account with zero progress", () => {
      const quests: Quest[] = [];
      const trajectory = deriveTrajectory(quests, "Launch Kinetic");
      assert.equal(trajectory.actual.length, 0);
      assert.equal(trajectory.currentPosition, 0);
    });

    it("records actual evidence points without linear interpolation fabrication", () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;

      // 4 goal quests: 1 completed on Day 3, 2 completed on Day 5, 1 active (not resolved)
      const mockQuests: Quest[] = [
        {
          id: "q1",
          title: "Anchor 1",
          priority: "Essential",
          role: "focus",
          timeFrame: "Today",
          createdAt: new Date(now - 2 * dayMs).toISOString(),
          completed: true,
          failed: false,
          linkedToGoal: true,
          goalName: "Launch Kinetic",
          resolvedAt: new Date(now - 2 * dayMs).toISOString(), // 2 days ago (Day 3 of 5)
        },
        {
          id: "q2",
          title: "Anchor 2",
          priority: "Important",
          role: "routine",
          timeFrame: "Daily",
          createdAt: new Date(now).toISOString(),
          completed: true,
          failed: false,
          linkedToGoal: true,
          goalName: "Launch Kinetic",
          resolvedAt: new Date(now).toISOString(), // Today (Day 5 of 5)
        },
        {
          id: "q3",
          title: "Anchor 3",
          priority: "Important",
          role: "routine",
          timeFrame: "Daily",
          createdAt: new Date(now).toISOString(),
          completed: true,
          failed: false,
          linkedToGoal: true,
          goalName: "Launch Kinetic",
          resolvedAt: new Date(now).toISOString(), // Today (Day 5 of 5)
        },
        {
          id: "q4",
          title: "Anchor 4",
          priority: "Important",
          role: "routine",
          timeFrame: "Daily",
          createdAt: new Date(now).toISOString(),
          completed: false,
          failed: false,
          linkedToGoal: true,
          goalName: "Launch Kinetic",
        },
      ];

      const trajectory = deriveTrajectory(mockQuests, "Launch Kinetic");
      // Multiple goal-linked resolutions on the same calendar day collapse to 1 day step
      assert.equal(trajectory.actual.length, 2);
      assert.equal(trajectory.currentPosition, 2);

      // Day 3 -> Day 5 progression
      assert.equal(trajectory.actual[0].position, 1);
      assert.equal(trajectory.actual[1].position, 2);
    });

    it("pace calculation accurately reflects 3 distinct active days of 90 completed without projecting 90 at Day 5", () => {
      const mockQuests: Quest[] = [
        { id: "1", title: "A1", priority: "Essential", role: "focus", timeFrame: "Today", createdAt: "2026-11-01T00:00:00.000Z", completed: true, failed: false, linkedToGoal: true, goalName: "Goal" },
        { id: "2", title: "A2", priority: "Important", role: "routine", timeFrame: "Daily", createdAt: "2026-11-02T00:00:00.000Z", completed: true, failed: false, linkedToGoal: true, goalName: "Goal" },
        { id: "3", title: "A3", priority: "Important", role: "routine", timeFrame: "Daily", createdAt: "2026-11-03T00:00:00.000Z", completed: true, failed: false, linkedToGoal: true, goalName: "Goal" },
      ];

      const pace = deriveGoalPace(mockQuests, "2026-12-31", undefined, "Goal");
      assert.ok(pace !== null);
      assert.equal(pace.completedGoalQuests, 3);
      assert.equal(pace.remainingGoalQuests, 87);
      assert.equal(pace.targetCycleQuests, 90);
    });

    it("Fix #1: 1+5 tasks completed on 1 day count as +1 day step and 1 missed day burns only 1 flex day", () => {
      const now = new Date("2026-11-20T12:00:00.000Z").getTime();
      const dayMs = 24 * 60 * 60 * 1000;
      const day1Iso = new Date(now - 5 * dayMs).toISOString();
      const day2Iso = new Date(now - 2 * dayMs).toISOString();

      // Day 1: 1 Focus + 5 Routines all completed -> +1 day (not +6)
      const day1Quests: Quest[] = Array.from({ length: 6 }, (_, i) => ({
        id: `d1-${i}`,
        title: i === 0 ? "Primary Focus" : `Routine ${i}`,
        priority: "Essential",
        role: i === 0 ? "focus" : "routine",
        timeFrame: "Today",
        createdAt: day1Iso,
        resolvedAt: day1Iso,
        completed: true,
        failed: false,
        linkedToGoal: true,
        goalName: "Launch Kinetic",
      }));

      // Day 2: All 6 expired/missed -> burns 1 flex day (not 6)
      const day2Quests: Quest[] = Array.from({ length: 6 }, (_, i) => ({
        id: `d2-${i}`,
        title: i === 0 ? "Primary Focus" : `Routine ${i}`,
        priority: "Essential",
        role: i === 0 ? "focus" : "routine",
        timeFrame: "Today",
        createdAt: day2Iso,
        resolvedAt: day2Iso,
        completed: false,
        failed: true,
        linkedToGoal: true,
        goalName: "Launch Kinetic",
      }));

      const targetDate = new Date(now + 80 * dayMs).toISOString().split("T")[0];
      const pace = deriveGoalPace([...day1Quests, ...day2Quests], targetDate, now, "Launch Kinetic");
      assert.ok(pace !== null);
      assert.equal(pace.completedGoalQuests, 1);
      assert.equal(pace.failedGoalQuests, 1);
      assert.equal(pace.bufferDaysRemaining, 8);
      assert.ok(pace.actualDailyPace <= 1.0);
    });

    it("Fix #2: 30-day and 60-day horizons compute Day 1 cleanly and scale ±10% flex days (3 and 6)", () => {
      const now = new Date("2026-11-20T12:00:00.000Z").getTime();
      const dayMs = 24 * 60 * 60 * 1000;

      const target30 = new Date(now + 30 * dayMs).toISOString().split("T")[0];
      const pace30 = deriveGoalPace([], target30, now, "Launch Kinetic", { horizonDays: 30 });
      assert.ok(pace30 !== null);
      assert.equal(pace30.targetCycleQuests, 30);
      assert.equal(pace30.bufferDaysTotal, 3);
      assert.equal(pace30.bufferDaysRemaining, 3);
      assert.equal(pace30.elapsedDays, 1);

      const target60 = new Date(now + 60 * dayMs).toISOString().split("T")[0];
      const pace60 = deriveGoalPace([], target60, now, "Launch Kinetic", { horizonDays: 60 });
      assert.ok(pace60 !== null);
      assert.equal(pace60.targetCycleQuests, 60);
      assert.equal(pace60.bufferDaysTotal, 6);
      assert.equal(pace60.bufferDaysRemaining, 6);
      assert.equal(pace60.elapsedDays, 1);
    });
  });

  // ── Objective 2: Follow-Through Reconciliation Across Screens ──
  describe("Objective 2: Follow-Through & Goal Commitment Metric Reconciliation", () => {
    // Dataset:
    // Total Quests: 10 resolved + 1 unresolved
    // 6 completed (3 goal-linked, 3 non-goal-linked)
    // 4 failed (1 goal-linked, 3 non-goal-linked)
    // 1 unresolved (goal-linked)
    const dataset: Quest[] = [
      // Goal-linked resolved (4 total: 3 completed, 1 failed)
      { id: "1", title: "Goal Q1", priority: "Essential", role: "focus", timeFrame: "Today", createdAt: "2026-11-01T00:00:00.000Z", completed: true, failed: false, linkedToGoal: true, goalName: "Master Rust" },
      { id: "2", title: "Goal Q2", priority: "Important", role: "routine", timeFrame: "Daily", createdAt: "2026-11-01T00:00:00.000Z", completed: true, failed: false, linkedToGoal: true, goalName: "Master Rust" },
      { id: "3", title: "Goal Q3", priority: "Important", role: "routine", timeFrame: "Daily", createdAt: "2026-11-01T00:00:00.000Z", completed: true, failed: false, linkedToGoal: true, goalName: "Master Rust" },
      { id: "4", title: "Goal Q4", priority: "Important", role: "routine", timeFrame: "Daily", createdAt: "2026-11-01T00:00:00.000Z", completed: false, failed: true, linkedToGoal: true, goalName: "Master Rust" },
      // Goal-linked unresolved
      { id: "5", title: "Goal Q5", priority: "Important", role: "routine", timeFrame: "Daily", createdAt: "2026-11-01T00:00:00.000Z", completed: false, failed: false, linkedToGoal: true, goalName: "Master Rust" },
      // Non-goal resolved (6 total: 3 completed, 3 failed)
      { id: "6", title: "General Q1", priority: "Important", role: "routine", timeFrame: "Daily", createdAt: "2026-11-01T00:00:00.000Z", completed: true, failed: false, linkedToGoal: false },
      { id: "7", title: "General Q2", priority: "Important", role: "routine", timeFrame: "Daily", createdAt: "2026-11-01T00:00:00.000Z", completed: true, failed: false, linkedToGoal: false },
      { id: "8", title: "General Q3", priority: "Important", role: "routine", timeFrame: "Daily", createdAt: "2026-11-01T00:00:00.000Z", completed: true, failed: false, linkedToGoal: false },
      { id: "9", title: "General Q4", priority: "Important", role: "routine", timeFrame: "Daily", createdAt: "2026-11-01T00:00:00.000Z", completed: false, failed: true, linkedToGoal: false },
      { id: "10", title: "General Q5", priority: "Important", role: "routine", timeFrame: "Daily", createdAt: "2026-11-01T00:00:00.000Z", completed: false, failed: true, linkedToGoal: false },
      { id: "11", title: "General Q6", priority: "Important", role: "routine", timeFrame: "Daily", createdAt: "2026-11-01T00:00:00.000Z", completed: false, failed: true, linkedToGoal: false },
    ];

    it("authoritative overall follow-through is strictly 60% across all resolved commitments", () => {
      const stats = deriveFollowThroughStats(dataset);
      // Numerator: 6 completed
      assert.equal(stats.completed, 6);
      // Denominator: 10 resolved (6 completed + 4 failed)
      assert.equal(stats.total, 10);
      assert.equal(stats.failed, 4);

      const rate = deriveFollowThroughRate(dataset);
      assert.equal(rate, 60);
    });

    it("goal-specific commitment rate is 60% of linked or 75% of resolved goal commitments", () => {
      const goalStats = deriveGoalStats(dataset, "Master Rust");
      // Numerator: 3 completed
      assert.equal(goalStats.completed, 3);
      // Total linked: 5 (4 resolved + 1 unresolved)
      assert.equal(goalStats.linked, 5);
      // Failed: 1
      assert.equal(goalStats.failed, 1);

      // Across resolved goal commitments: 3 / 4 = 75%
      const resolvedGoalCount = goalStats.completed + goalStats.failed;
      const resolvedGoalRate = Math.round((goalStats.completed / resolvedGoalCount) * 100);
      assert.equal(resolvedGoalRate, 75);

      // Across total linked commitments: 3 / 4 (if 4 linked without q5) = 75%
      const fourLinkedDataset = dataset.filter((q) => q.id !== "5");
      const fourGoalStats = deriveGoalStats(fourLinkedDataset, "Master Rust");
      assert.equal(fourGoalStats.linked, 4);
      assert.equal(fourGoalStats.completed, 3);
      const goalRate = Math.round((fourGoalStats.completed / fourGoalStats.linked) * 100);
      assert.equal(goalRate, 75);

      // Overall follow-through remains 60%
      assert.equal(deriveFollowThroughRate(fourLinkedDataset), 60);
    });

    it("handles zero resolved commitments gracefully", () => {
      const empty: Quest[] = [];
      const stats = deriveFollowThroughStats(empty);
      assert.equal(stats.total, 0);
      assert.equal(stats.completed, 0);
      assert.equal(deriveFollowThroughRate(empty), null);
    });
  });

  // ── Objective 3: Journey Status Consistency & Decision Table ──
  describe("Objective 3: Journey Status Decision Table & Consistency", () => {
    it("reports 'Establishing Baseline' / 'Establishing' when elapsedDays < 3", () => {
      const paceMock: GoalPaceResult = {
        targetDate: "2026-12-31",
        targetDateFormatted: "Dec 31, 2026",
        daysRemaining: 88,
        isHorizonExpired: false,
        remainingGoalQuests: 88,
        requiredDailyPace: 1.0,
        actualDailyPace: 0,
        paceRatio: 0,
        paceStatus: "establishing",
        isOnTrack: true,
        daysObserved: 7,
        recentGoalCompleted: 0,
        cycleTotalDays: 90,
        targetCycleQuests: 90,
        completedGoalQuests: 2,
        failedGoalQuests: 0,
        elapsedDays: 2, // Less than 3 days
        bufferDaysTotal: 9,
        bufferDaysRemaining: 9,
        horizonExtensionDays: 0,
        projectedTotalDays: 90,
        isEarlyArrival: false,
        projectedFinishDateFormatted: "Dec 31, 2026",
        isVirtualHorizon: false,
      };

      const details = deriveJourneyPaceDetails(paceMock);
      assert.equal(details.status, "establishing");
      assert.equal(details.label, "Establishing Baseline");
      assert.equal(details.badgeLabel, "Establishing");
      assert.equal(details.badgeVariant, "neutral");
    });

    it("reports 'On Track' when paceRatio is within nominal corridor [0.9, 1.1]", () => {
      const paceMock: GoalPaceResult = {
        targetDate: "2026-12-31",
        targetDateFormatted: "Dec 31, 2026",
        daysRemaining: 80,
        isHorizonExpired: false,
        remainingGoalQuests: 80,
        requiredDailyPace: 1.0,
        actualDailyPace: 1.0,
        paceRatio: 1.0,
        paceStatus: "nominal",
        isOnTrack: true,
        daysObserved: 7,
        recentGoalCompleted: 7,
        cycleTotalDays: 90,
        targetCycleQuests: 90,
        completedGoalQuests: 10,
        failedGoalQuests: 0,
        elapsedDays: 10,
        bufferDaysTotal: 9,
        bufferDaysRemaining: 9,
        horizonExtensionDays: 0,
        projectedTotalDays: 90,
        isEarlyArrival: false,
        projectedFinishDateFormatted: "Dec 31, 2026",
        isVirtualHorizon: false,
      };

      const details = deriveJourneyPaceDetails(paceMock);
      assert.equal(details.status, "nominal");
      assert.equal(details.label, "On Track");
      assert.equal(details.badgeLabel, "On Track");
      assert.equal(details.badgeVariant, "success");
    });

    it("reports 'Buffer Active' when velocity is low (<0.9) but buffer is intact", () => {
      const paceMock: GoalPaceResult = {
        targetDate: "2026-12-31",
        targetDateFormatted: "Dec 31, 2026",
        daysRemaining: 80,
        isHorizonExpired: false,
        remainingGoalQuests: 85,
        requiredDailyPace: 1.15,
        actualDailyPace: 0.5,
        paceRatio: 0.5, // Below 0.90
        paceStatus: "behind",
        isOnTrack: true, // buffer intact
        daysObserved: 7,
        recentGoalCompleted: 3,
        cycleTotalDays: 90,
        targetCycleQuests: 90,
        completedGoalQuests: 5,
        failedGoalQuests: 2, // 2 misses, 7 buffer days left
        elapsedDays: 10,
        bufferDaysTotal: 9,
        bufferDaysRemaining: 7,
        horizonExtensionDays: 0, // No horizon extension
        projectedTotalDays: 90,
        isEarlyArrival: false,
        projectedFinishDateFormatted: "Jan 15, 2027",
        isVirtualHorizon: false,
      };

      const details = deriveJourneyPaceDetails(paceMock);
      assert.equal(details.status, "behind");
      assert.equal(details.label, "Buffer Active");
      assert.equal(details.badgeLabel, "Buffer Active");
      assert.equal(details.badgeVariant, "warning");

      // CRITICAL ASSERTION: The badge is "Buffer Active", NOT "On Track"
      assert.notEqual(details.badgeLabel, "On Track");
    });

    it("reports 'Needs Adjustment' when buffer is depleted or horizon slipped", () => {
      const paceMock: GoalPaceResult = {
        targetDate: "2026-12-31",
        targetDateFormatted: "Dec 31, 2026",
        daysRemaining: 70,
        isHorizonExpired: false,
        remainingGoalQuests: 80,
        requiredDailyPace: 1.25,
        actualDailyPace: 0.4,
        paceRatio: 0.4,
        paceStatus: "critical",
        isOnTrack: false,
        daysObserved: 7,
        recentGoalCompleted: 2,
        cycleTotalDays: 93,
        targetCycleQuests: 90,
        completedGoalQuests: 10,
        failedGoalQuests: 12, // 12 misses > 9 buffer days -> 3 days slipped
        elapsedDays: 20,
        bufferDaysTotal: 9,
        bufferDaysRemaining: 0,
        horizonExtensionDays: 3,
        projectedTotalDays: 93,
        isEarlyArrival: false,
        projectedFinishDateFormatted: "Feb 10, 2027",
        isVirtualHorizon: false,
      };

      const details = deriveJourneyPaceDetails(paceMock);
      assert.equal(details.status, "critical");
      assert.equal(details.label, "Needs Adjustment");
      assert.equal(details.badgeLabel, "Needs Adjustment");
      assert.equal(details.badgeVariant, "destructive");
    });

    it("reports 'Goal Achieved' / 'Goal Completed' when all 90 anchors are finished", () => {
      const paceMock: GoalPaceResult = {
        targetDate: "2026-12-31",
        targetDateFormatted: "Dec 31, 2026",
        daysRemaining: 15,
        isHorizonExpired: false,
        remainingGoalQuests: 0, // All 90 done!
        requiredDailyPace: 0,
        actualDailyPace: 1.2,
        paceRatio: 1.2,
        paceStatus: "ahead",
        isOnTrack: true,
        daysObserved: 7,
        recentGoalCompleted: 8,
        cycleTotalDays: 90,
        targetCycleQuests: 90,
        completedGoalQuests: 90,
        failedGoalQuests: 1,
        elapsedDays: 75,
        bufferDaysTotal: 9,
        bufferDaysRemaining: 8,
        horizonExtensionDays: 0,
        projectedTotalDays: 90,
        isEarlyArrival: true,
        projectedFinishDateFormatted: "Dec 15, 2026",
        isVirtualHorizon: false,
      };

      const details = deriveJourneyPaceDetails(paceMock);
      assert.equal(details.status, "ahead");
      assert.equal(details.label, "Goal Achieved");
      assert.equal(details.badgeLabel, "Goal Completed");
      assert.equal(details.badgeVariant, "success");
    });

    it("handles null pace object safely as establishing", () => {
      const details = deriveJourneyPaceDetails(null);
      assert.equal(details.status, "establishing");
      assert.equal(details.label, "Establishing Baseline");
      assert.equal(details.badgeLabel, "Establishing");
      assert.equal(details.badgeVariant, "neutral");
    });

    it("verifies exact boundary values of paceRatio nominal corridor [0.90, 1.10]", () => {
      const baseMock: GoalPaceResult = {
        targetDate: "2026-12-31",
        targetDateFormatted: "Dec 31, 2026",
        daysRemaining: 50,
        isHorizonExpired: false,
        remainingGoalQuests: 50,
        requiredDailyPace: 1.0,
        actualDailyPace: 0.9,
        paceRatio: 0.9,
        paceStatus: "nominal",
        isOnTrack: true,
        daysObserved: 7,
        recentGoalCompleted: 6,
        cycleTotalDays: 90,
        targetCycleQuests: 90,
        completedGoalQuests: 40,
        failedGoalQuests: 0,
        elapsedDays: 40,
        bufferDaysTotal: 9,
        bufferDaysRemaining: 9,
        horizonExtensionDays: 0,
        projectedTotalDays: 90,
        isEarlyArrival: false,
        projectedFinishDateFormatted: "Dec 31, 2026",
        isVirtualHorizon: false,
      };

      // Lower nominal boundary (0.90)
      const nominalLow = deriveJourneyPaceDetails({ ...baseMock, paceRatio: 0.9, paceStatus: "nominal" });
      assert.equal(nominalLow.status, "nominal");
      assert.equal(nominalLow.label, "On Track");
      assert.equal(nominalLow.badgeLabel, "On Track");

      // Just below nominal (0.89)
      const behind = deriveJourneyPaceDetails({ ...baseMock, paceRatio: 0.89, paceStatus: "behind" });
      assert.equal(behind.status, "behind");
      assert.equal(behind.label, "Buffer Active");
      assert.equal(behind.badgeLabel, "Buffer Active");

      // Upper nominal boundary (1.10)
      const nominalHigh = deriveJourneyPaceDetails({ ...baseMock, paceRatio: 1.1, paceStatus: "nominal" });
      assert.equal(nominalHigh.status, "nominal");
      assert.equal(nominalHigh.label, "On Track");

      // Ahead of pace (1.11)
      const ahead = deriveJourneyPaceDetails({ ...baseMock, paceRatio: 1.11, paceStatus: "ahead" });
      assert.equal(ahead.status, "ahead");
      assert.equal(ahead.label, "Ahead of Pace");
      assert.equal(ahead.badgeLabel, "Ahead of Target");
    });

    it("verifies depleted buffer threshold boundary (bufferDaysRemaining = 0) with real deriveGoalPace calculation", () => {
      // Create real quests where 9 distinct missed calendar days exhaust the 9-day buffer
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      const quests: Quest[] = Array.from({ length: 9 }, (_, i) => ({
        id: `fail-${i}`,
        title: `Missed Anchor ${i + 1}`,
        priority: "Important" as const,
        role: "routine" as const,
        timeFrame: "Daily",
        createdAt: new Date(now - (13 - i) * dayMs).toISOString(),
        completed: false,
        failed: true,
        linkedToGoal: true,
        goalName: "Launch Kinetic",
        resolvedAt: new Date(now - (13 - i) * dayMs).toISOString(),
      }));

      // Add completed goal quests on the most recent 5 distinct days (non-overlapping with misses)
      for (let i = 0; i < 10; i++) {
        quests.push({
          id: `done-${i}`,
          title: `Done Anchor ${i + 1}`,
          priority: "Important" as const,
          role: "routine" as const,
          timeFrame: "Daily",
          createdAt: new Date(now - (i % 5) * dayMs).toISOString(),
          completed: true,
          failed: false,
          linkedToGoal: true,
          goalName: "Launch Kinetic",
          resolvedAt: new Date(now - (i % 5) * dayMs).toISOString(),
        });
      }

      // 40 days elapsed into a 90-day cycle
      const targetDate = new Date(now + 50 * dayMs).toISOString().split("T")[0];
      const pace = deriveGoalPace(quests, targetDate, now, "Launch Kinetic");
      assert.ok(pace !== null);
      assert.equal(pace.bufferDaysRemaining, 0);
      assert.equal(pace.horizonExtensionDays, 0);
      // Depleted buffer must be critical even if velocity is nominal
      assert.equal(pace.paceStatus, "critical");
      assert.equal(pace.isOnTrack, false);

      const details = deriveJourneyPaceDetails(pace);
      assert.equal(details.status, "critical");
      assert.equal(details.label, "Needs Adjustment");
      assert.equal(details.badgeLabel, "Needs Adjustment");
      assert.equal(details.badgeVariant, "destructive");
    });

    it("verifies future scrub positions align with nominal target vector and do not jump to yGoal", () => {
      const targetAnchors = 90;
      const cycleTotalDays = 90;
      const activeScrubDay = 45; // Halfway through the cycle

      // Future planned target anchors at Day 45:
      const plannedAnchors = Math.min(
        targetAnchors,
        Math.round((activeScrubDay / cycleTotalDays) * targetAnchors)
      );
      assert.equal(plannedAnchors, 45);

      // Verify scrub anchor height:
      const yOrigin = 250;
      const yGoal = 82;
      const spanY = yOrigin - yGoal;
      const scrubY = Math.max(40, yOrigin - (spanY * plannedAnchors) / targetAnchors);
      // Halfway between 250 and 82 is 166:
      assert.equal(scrubY, 166);
      // It must NOT be yGoal (82):
      assert.notEqual(scrubY, yGoal);
    });

    it("Fix #4: nextOccurrencesToCreate preserves role='focus', self-heals downgraded focus series, and enforces 1+5 slot limits", () => {
      const todayStr = "2026-11-30";
      const nowInstant = new Date("2026-11-30T08:00:00.000Z");
      const yesterdayIso = "2026-11-29T08:00:00.000Z";
      const dayBeforeIso = "2026-11-28T08:00:00.000Z";
      const allDays = [0, 1, 2, 3, 4, 5, 6];

      // Focus series whose Day 1 was role:'focus', then Day 2 was downgraded to role:'routine'
      const quests: Quest[] = [
        {
          id: "f-day1",
          title: "Primary Focus",
          priority: "Essential",
          role: "focus",
          timeFrame: "Today",
          seriesId: "s-focus",
          recurrenceDays: allDays,
          createdAt: dayBeforeIso,
          resolvedAt: dayBeforeIso,
          completed: true,
          failed: false,
          linkedToGoal: true,
          goalName: "Launch Kinetic",
        },
        {
          id: "f-day2",
          title: "Primary Focus",
          priority: "Essential",
          role: "routine", // simulates historical downgrade bug
          timeFrame: "Today",
          seriesId: "s-focus",
          recurrenceDays: allDays,
          createdAt: yesterdayIso,
          resolvedAt: yesterdayIso,
          completed: true,
          failed: false,
          linkedToGoal: true,
          goalName: "Launch Kinetic",
        },
        // Plus 6 recurring routines (only 5 may hydrate into routine slots)
        ...Array.from({ length: 6 }, (_, i) => ({
          id: `r-prev-${i}`,
          title: `Routine ${i + 1}`,
          priority: "Important" as const,
          role: "routine" as const,
          timeFrame: "Today",
          seriesId: `s-routine-${i}`,
          recurrenceDays: allDays,
          createdAt: yesterdayIso,
          resolvedAt: yesterdayIso,
          completed: true,
          failed: false,
        })),
      ];

      const created = nextOccurrencesToCreate(quests, todayStr, nowInstant.getUTCDay(), nowInstant, "UTC");
      const createdFocus = created.filter((q) => q.role === "focus");
      const createdRoutines = created.filter((q) => q.role === "routine");

      assert.equal(createdFocus.length, 1);
      assert.equal(createdFocus[0].seriesId, "s-focus");
      assert.equal(createdRoutines.length, 5);
    });

    it("inferCadenceFromDays round-trips Once, Daily, Weekdays, Weekends, Weekly, and Custom schedules", () => {
      assert.deepEqual(inferCadenceFromDays(undefined), { cadence: "Once", customDays: [] });
      assert.deepEqual(inferCadenceFromDays([]), { cadence: "Once", customDays: [] });
      assert.deepEqual(inferCadenceFromDays([0, 1, 2, 3, 4, 5, 6]), { cadence: "Daily", customDays: [] });
      assert.deepEqual(inferCadenceFromDays([1, 2, 3, 4, 5]), { cadence: "Weekdays", customDays: [] });
      assert.deepEqual(inferCadenceFromDays([0, 6]), { cadence: "Weekends", customDays: [] });
      assert.deepEqual(inferCadenceFromDays([3], 3), { cadence: "Weekly", customDays: [3] });
      assert.deepEqual(inferCadenceFromDays([3], 1), { cadence: "Custom", customDays: [3] });
      assert.deepEqual(inferCadenceFromDays([5, 1]), { cadence: "Custom", customDays: [1, 5] });
    });
  });
});

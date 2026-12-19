import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deriveTrajectoryMilestoneDays } from "../paceEngine.ts";
import {
  CHART_SCRUB_THRESHOLD_PX,
  EDGE_SWIPE_EXCLUSION_PX,
  isTouchInEdgeExclusionZone,
  resolveTouchDragAxis,
} from "../gestures.ts";
import {
  COMPLETION_UNDO_WINDOW_MS,
  executeCompletionWithUndo,
  type ToastActionDescriptor,
} from "../completionUndoToast.tsx";

describe("deriveTrajectoryMilestoneDays", () => {
  it("never exceeds cycleTotalDays on 30d or shorter horizons", () => {
    for (const total of [1, 5, 7, 14, 21, 30, 45, 60, 90, 240]) {
      const marks = deriveTrajectoryMilestoneDays(total);
      for (const m of marks) {
        assert.ok(m > 1 && m < total, `mark D${m} must be strictly inside 1..${total}`);
      }
    }
    assert.deepEqual(deriveTrajectoryMilestoneDays(30), [10, 20]);
    assert.deepEqual(deriveTrajectoryMilestoneDays(60), [15, 30, 45]);
    assert.deepEqual(deriveTrajectoryMilestoneDays(90), [15, 30, 45, 60, 75]);
  });
});

describe("OS gesture edge exclusion & chart vertical scroll lock", () => {
  it("blocks swipes starting within 28px of left/right viewport edges", () => {
    assert.equal(EDGE_SWIPE_EXCLUSION_PX, 28);
    assert.equal(isTouchInEdgeExclusionZone(0, 390), true);
    assert.equal(isTouchInEdgeExclusionZone(27, 390), true);
    assert.equal(isTouchInEdgeExclusionZone(28, 390), false);
    assert.equal(isTouchInEdgeExclusionZone(195, 390), false);
    assert.equal(isTouchInEdgeExclusionZone(362, 390), false);
    assert.equal(isTouchInEdgeExclusionZone(363, 390), true);
    assert.equal(isTouchInEdgeExclusionZone(390, 390), true);
  });

  it("locks vertical drags to page scroll and clearly horizontal drags to SVG scrub", () => {
    assert.equal(CHART_SCRUB_THRESHOLD_PX, 8);
    assert.equal(resolveTouchDragAxis(3, 2), null);
    assert.equal(resolveTouchDragAxis(4, 10), "y");
    assert.equal(resolveTouchDragAxis(10, -10), "y");
    assert.equal(resolveTouchDragAxis(15, 4), "x");
    assert.equal(resolveTouchDragAxis(-18, 2), "x");
  });
});

describe("executeCompletionWithUndo", () => {
  it("exposes a 5000ms undo toast on success and triggers undoCompletion once per tap", async () => {
    let shownToast: ToastActionDescriptor | null = null;
    let triggerToastUndo: (() => void) | null = null;
    const undoCalls: Array<{ questId: string; dayKey?: string }> = [];

    const ok = await executeCompletionWithUndo({
      questId: "q-focus-1",
      questTitle: "Write architecture memo",
      dayKey: "2026-12-18",
      completeQuest: async () => ({ error: null }),
      undoCompletion: async (questId, dayKey) => {
        undoCalls.push({ questId, dayKey });
        return { error: null };
      },
      showUndoToast: (descriptor, onUndo) => {
        shownToast = descriptor;
        triggerToastUndo = onUndo;
      },
    });

    assert.equal(ok, true);
    assert.equal(shownToast?.duration, COMPLETION_UNDO_WINDOW_MS);
    assert.equal(COMPLETION_UNDO_WINDOW_MS, 5000);
    assert.equal(shownToast?.description, "Write architecture memo");

    assert.ok(triggerToastUndo);
    triggerToastUndo();
    triggerToastUndo(); // duplicate tap ignored while undone
    await new Promise((r) => setTimeout(r, 10));

    assert.deepEqual(undoCalls, [{ questId: "q-focus-1", dayKey: "2026-12-18" }]);
  });

  it("skips undo toast and notifies onError if completion fails", async () => {
    let toastCount = 0;
    let receivedError: unknown = null;

    const ok = await executeCompletionWithUndo({
      questId: "q-fail",
      questTitle: "Skipped task",
      completeQuest: async () => ({ error: new Error("network down") }),
      undoCompletion: async () => ({ error: null }),
      onError: (err) => {
        receivedError = err;
      },
      showUndoToast: () => {
        toastCount += 1;
      },
    });

    assert.equal(ok, false);
    assert.equal(toastCount, 0);
    assert.ok(receivedError instanceof Error);
  });
});

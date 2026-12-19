export const EDGE_SWIPE_EXCLUSION_PX = 28;
export const CHART_SCRUB_THRESHOLD_PX = 8;

/**
 * Returns true when a touch begins inside the system navigation edge zones
 * (28px left/right) so OS back gestures (Android 14+ / iOS) are never hijacked.
 */
export function isTouchInEdgeExclusionZone(clientX: number, viewportWidth: number): boolean {
  if (!Number.isFinite(clientX) || !Number.isFinite(viewportWidth) || viewportWidth <= 0) {
    return false;
  }
  return (
    clientX < EDGE_SWIPE_EXCLUSION_PX ||
    clientX > viewportWidth - EDGE_SWIPE_EXCLUSION_PX
  );
}

export type TouchAxisLock = "x" | "y" | null;

/**
 * Locks touch gestures to vertical scrolling vs horizontal SVG scrubbing so
 * vertical page scrolls on mobile are not trapped inside interactive charts.
 */
export function resolveTouchDragAxis(
  dx: number,
  dy: number,
  thresholdPx: number = CHART_SCRUB_THRESHOLD_PX,
): TouchAxisLock {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
  if (Math.hypot(dx, dy) < thresholdPx) return null;
  if (Math.abs(dy) >= Math.abs(dx)) return "y";
  return Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : null;
}

import { useId, useRef, useState, useCallback, useMemo } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { TIS_EASINGS } from "@/lib/motion-tokens";
import { triggerHaptic } from "@/lib/haptics";
import { resolveTouchDragAxis, type TouchAxisLock } from "@/lib/gestures";
import {
  diffCalendarDays,
  toLocalDateKey,
  type PaceStatus,
  type TrajectoryPoint,
} from "@/lib/trajectory";

interface TrajectoryVisualizerProps {
  completedQuests: number;
  targetQuests?: number;
  elapsedDays?: number;
  daysRemaining?: number;
  isHorizonExpired?: boolean;
  actualPoints?: TrajectoryPoint[];
  bufferDaysRemaining?: number;
  bufferDaysTotal?: number;
  paceRatio?: number;
  isOnTrack: boolean;
  paceStatus?: PaceStatus;
  usingBuffer?: boolean;
  goalLabel?: string;
  finishDateLabel?: string;
  originalTargetDateLabel?: string;
  goalStartDate?: string | null;
  timezone?: string;
  weeklyRhythmLabel?: string;
  className?: string;
  cycleTotalDays?: number;
  horizonExtensionDays?: number;
  isEarlyArrival?: boolean;
  allowScrubbing?: boolean;
}

interface Point {
  x: number;
  y: number;
}

const WIDTH = 680;
const HEIGHT = 360;

function getPointDay(
  pt: TrajectoryPoint,
  index: number,
  total: number,
  safeElapsed: number,
  nowMs: number,
  goalStartDate?: string | null,
  timezone?: string,
): number {
  if (pt.timestamp && goalStartDate) {
    try {
      const ptKey = toLocalDateKey(pt.timestamp, timezone || "UTC");
      const dayNum = diffCalendarDays(goalStartDate, ptKey) + 1;
      if (Number.isFinite(dayNum) && dayNum >= 1) {
        return Math.min(safeElapsed, dayNum);
      }
    } catch {
      // Fallback below
    }
  }
  if (pt.timestamp) {
    const ptMs = new Date(pt.timestamp).getTime();
    if (!isNaN(ptMs)) {
      const daysAgo = Math.max(0, (nowMs - ptMs) / (1000 * 60 * 60 * 24));
      return Math.min(safeElapsed, Math.max(1, safeElapsed - daysAgo));
    }
  }
  return Math.min(safeElapsed, Math.max(1, ((index + 1) / total) * safeElapsed));
}

/**
 * Generates a smooth, non-overshooting cubic Bezier path through sorted points
 * so daily progress reads cleanly instead of sharp polyline corners.
 */
function buildSmoothPath(points: Point[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  if (points.length === 2) {
    const [a, b] = points;
    const cx = (a.x + b.x) / 2;
    return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} C ${cx.toFixed(1)} ${a.y.toFixed(1)}, ${cx.toFixed(1)} ${b.y.toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = Math.min(points.length - 1, i + 2);
    const p3Pt = points[p3];

    const tension = 0.18;
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = Math.min(Math.max(p1.y + (p2.y - p0.y) * tension, Math.min(p1.y, p2.y)), Math.max(p1.y, p2.y));
    const cp2x = p2.x - (p3Pt.x - p1.x) * tension;
    const cp2y = Math.min(Math.max(p2.y - (p3Pt.y - p1.y) * tension, Math.min(p1.y, p2.y)), Math.max(p1.y, p2.y));

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export function TrajectoryVisualizer({
  completedQuests,
  targetQuests = 90,
  elapsedDays = 1,
  daysRemaining: daysRemainingProp,
  actualPoints = [],
  bufferDaysRemaining,
  bufferDaysTotal,
  isOnTrack,
  paceStatus,
  finishDateLabel,
  originalTargetDateLabel,
  goalStartDate,
  timezone,
  weeklyRhythmLabel,
  className,
  cycleTotalDays = 90,
  horizonExtensionDays = 0,
  isEarlyArrival = false,
  allowScrubbing = true,
}: TrajectoryVisualizerProps) {
  const areaGradId = useId();
  const coneGradId = useId();
  const hatchPatternId = useId();
  const shouldReduceMotion = useReducedMotion();
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [scrubX, setScrubX] = useState<number | null>(null);
  const lastMilestoneRef = useRef<number | null>(null);
  const touchDragRef = useRef<{ startX: number; startY: number; axis: TouchAxisLock } | null>(null);

  const nowMs = useMemo(() => Date.now(), []);

  // Full-width canvas — zero Y-axis clutter so the progress curve owns the viewport
  const xOrigin = 16;
  const xGoal = WIDTH - 18;
  const spanX = xGoal - xOrigin;

  const yOrigin = 324;
  const yGoal = 34;
  const spanY = yOrigin - yGoal;

  const targetTotal = Math.max(1, targetQuests || 90);
  const totalDays = Math.max(1, cycleTotalDays || targetTotal);
  const safeElapsed = Math.max(1, Math.min(totalDays, elapsedDays));
  const safeCompleted = Math.max(0, Math.min(targetTotal, completedQuests));
  const safeBufferTotal = Math.max(1, bufferDaysTotal ?? Math.round(targetTotal * 0.1));
  const daysLeft =
    daysRemainingProp !== undefined
      ? Math.max(0, daysRemainingProp)
      : Math.max(0, totalDays - safeElapsed);

  const xCurrent = xOrigin + (spanX * safeElapsed) / totalDays;
  const yCurrent = Math.max(yGoal - 8, yOrigin - (spanY * safeCompleted) / targetTotal);
  const xOriginalGoal = xOrigin + (spanX * Math.min(totalDays, targetTotal)) / totalDays;

  const isEstablishing = (paceStatus ?? (safeElapsed < 3 ? "establishing" : "nominal")) === "establishing";
  const isNearHorizonWithoutTarget = xCurrent >= xGoal - 10 && safeCompleted < targetTotal;

  // Mathematically congruent Safe Zone corridor:
  // A user inside their buffer (horizonExtensionDays === 0) has done >= elapsed - 1 - bufferTotal.
  // Keeping the lower Safe Zone edge at (d - 1 - bufferTotal - 0.5) guarantees that any "On pace"
  // state stays visibly inside the Safe Zone corridor, while overflow (> buffer) drops below it.
  const { conePath, coneUpperEdge, coneLowerEdge, coneTopAtOriginalGoal } = useMemo(() => {
    const samples = 28;
    const upperPts: Point[] = [];
    const lowerPts: Point[] = [];
    const upperSpanDays = Math.min(totalDays, targetTotal);

    for (let i = 0; i <= samples; i++) {
      const day = (i / samples) * upperSpanDays;
      const px = xOrigin + (spanX * day) / totalDays;
      const progressFrac = Math.min(1, day / targetTotal);
      const centerSteps = progressFrac * targetTotal;

      // Top margin grows cleanly from initial ~2 steps up to buffer cap
      const topSteps = Math.min(
        targetTotal,
        centerSteps + Math.max(1.5, safeBufferTotal * (0.28 + 0.72 * progressFrac)),
      );
      // Lower margin matches exact buffer allowance (1 day open today + B buffer days + 0.5 stroke clearance)
      const bottomSteps = Math.max(0, Math.min(targetTotal, day - 1 - safeBufferTotal - 0.5));

      upperPts.push({ x: px, y: Math.max(16, yOrigin - (spanY * topSteps) / targetTotal) });
      lowerPts.push({ x: px, y: yOrigin - (spanY * bottomSteps) / targetTotal });
    }

    if (totalDays > upperSpanDays) {
      const lastTopY = upperPts[upperPts.length - 1].y;
      const lastBotY = lowerPts[lowerPts.length - 1].y;
      upperPts.push({ x: xGoal, y: lastTopY });
      lowerPts.push({ x: xGoal, y: lastBotY });
    }

    const topPath = upperPts
      .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ");
    const botPath = lowerPts
      .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ");
    const reversedBot = [...lowerPts]
      .reverse()
      .map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ");

    return {
      conePath: `${topPath} ${reversedBot} Z`,
      coneUpperEdge: topPath,
      coneLowerEdge: botPath,
      coneTopAtOriginalGoal: upperPts[Math.min(samples, upperPts.length - 1)].y,
    };
  }, [xOrigin, xGoal, yOrigin, spanX, spanY, targetTotal, totalDays, safeBufferTotal]);

  // Projected path forward from today resuming 1 step/day toward finish:
  // Always lands inside the Safe Zone when on pace (horizonExtensionDays === 0)
  // rather than multiplying remaining months by an early missed-day ratio.
  const remainingCycleDays = Math.max(0, totalDays - safeElapsed);
  const projectedFinishY =
    horizonExtensionDays > 0
      ? yGoal
      : Math.max(
          yGoal,
          Math.min(
            yOrigin - (spanY * Math.max(safeCompleted, targetTotal - (bufferDaysRemaining !== undefined ? Math.max(0, safeBufferTotal - bufferDaysRemaining) : 0))) / targetTotal,
            yCurrent,
          ),
        );

  const isBehind =
    !isEstablishing &&
    safeCompleted < targetTotal &&
    (horizonExtensionDays > 0 || paceStatus === "behind" || paceStatus === "critical" || !isOnTrack);

  const deltaBadgeLabel =
    safeCompleted >= targetTotal
      ? "Done"
      : horizonExtensionDays > 0
        ? `+${horizonExtensionDays}d shifted`
        : isEarlyArrival
          ? "Ahead"
          : isEstablishing
            ? "Started"
            : "On pace";

  const statusHeadline =
    safeCompleted >= targetTotal
      ? "Goal reached"
      : horizonExtensionDays > 0 && finishDateLabel
        ? originalTargetDateLabel
          ? `${originalTargetDateLabel} -> ${finishDateLabel}`
          : `Moved to ${finishDateLabel}`
        : finishDateLabel
          ? `Finishes ${finishDateLabel}`
          : isEstablishing
            ? "Day 1 underway"
            : "On schedule";

  const sortedPoints = useMemo(() => {
    return [...actualPoints].sort((a, b) =>
      (a.timestamp || "").localeCompare(b.timestamp || ""),
    );
  }, [actualPoints]);

  const { smoothLinePath, areaFillPath, plotNodes } = useMemo(() => {
    const pts: Point[] = [{ x: xOrigin, y: yOrigin }];

    if (sortedPoints.length > 0) {
      const stride = Math.max(1, Math.floor(sortedPoints.length / 16));
      for (let i = 0; i < sortedPoints.length; i += stride) {
        const pt = sortedPoints[i];
        const ptDay = getPointDay(
          pt,
          i,
          sortedPoints.length,
          safeElapsed,
          nowMs,
          goalStartDate,
          timezone,
        );
        const px = xOrigin + (spanX * ptDay) / totalDays;
        const clampedPos = Math.min(safeCompleted, Math.min(targetTotal, pt.position));
        const py = Math.max(yGoal - 8, yOrigin - (spanY * clampedPos) / targetTotal);
        if (px > pts[pts.length - 1].x + 8) {
          pts.push({ x: px, y: py });
        }
      }
    }

    if (xCurrent > pts[pts.length - 1].x + 1) {
      pts.push({ x: xCurrent, y: yCurrent });
    } else if (pts.length > 1) {
      pts[pts.length - 1] = { x: xCurrent, y: yCurrent };
    } else {
      pts.push({ x: xCurrent, y: yCurrent });
    }

    const line = buildSmoothPath(pts);
    const last = pts[pts.length - 1];
    const area = `${line} L ${last.x.toFixed(1)} ${yOrigin} L ${xOrigin} ${yOrigin} Z`;
    const interiorNodes = pts.slice(1, -1);
    return { smoothLinePath: line, areaFillPath: area, plotNodes: interiorNodes };
  }, [
    sortedPoints,
    safeElapsed,
    totalDays,
    targetTotal,
    safeCompleted,
    xOrigin,
    yOrigin,
    yGoal,
    spanX,
    spanY,
    xCurrent,
    yCurrent,
    nowMs,
    goalStartDate,
    timezone,
  ]);

  const updateScrubFromClientX = useCallback(
    (clientX: number, targetWidth: number, targetLeft: number) => {
      const scale = WIDTH / targetWidth;
      const relX = (clientX - targetLeft) * scale;
      const clampedX = Math.max(xOrigin, Math.min(xGoal, relX));
      setScrubX(clampedX);

      const scrubDay = Math.max(1, Math.round(((clampedX - xOrigin) / spanX) * totalDays));
      if (scrubDay % 15 === 0 && scrubDay !== lastMilestoneRef.current) {
        triggerHaptic("light");
        lastMilestoneRef.current = scrubDay;
      }
    },
    [xOrigin, xGoal, spanX, totalDays],
  );

  const handleSvgScrub = useCallback(
    (clientX: number) => {
      if (!allowScrubbing || !svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      if (!rect.width) return;
      updateScrubFromClientX(clientX, rect.width, rect.left);
    },
    [allowScrubbing, updateScrubFromClientX],
  );

  const activeScrubDay =
    scrubX !== null ? Math.max(1, Math.round(((scrubX - xOrigin) / spanX) * totalDays)) : null;

  const scrubValue = useMemo(() => {
    if (activeScrubDay === null) return null;
    if (activeScrubDay === safeElapsed) return safeCompleted;
    if (activeScrubDay < safeElapsed) {
      if (sortedPoints.length === 0) return Math.round((activeScrubDay / safeElapsed) * safeCompleted);
      let recorded = 0;
      for (let i = 0; i < sortedPoints.length; i++) {
        const pt = sortedPoints[i];
        const day = Math.floor(
          getPointDay(pt, i, sortedPoints.length, safeElapsed, nowMs, goalStartDate, timezone),
        );
        if (day <= activeScrubDay) recorded = Math.min(safeCompleted, pt.position);
      }
      return recorded;
    }
    return Math.min(targetTotal, Math.round((activeScrubDay / totalDays) * targetTotal));
  }, [
    activeScrubDay,
    safeElapsed,
    safeCompleted,
    sortedPoints,
    targetTotal,
    totalDays,
    nowMs,
    goalStartDate,
    timezone,
  ]);

  const displayedCount = activeScrubDay !== null && scrubValue !== null ? scrubValue : safeCompleted;
  const displayedPct = Math.round((displayedCount / targetTotal) * 100);
  const activeCalloutX = scrubX !== null ? scrubX : xCurrent;
  const activeCalloutY =
    scrubX !== null
      ? Math.max(yGoal - 8, yOrigin - (spanY * Math.min(targetTotal, scrubValue ?? 0)) / targetTotal)
      : yCurrent;

  const coneLabelPctX = ((xOrigin + Math.min(spanX, (spanX * targetTotal) / totalDays) * 0.68) / WIDTH) * 100;
  const coneLabelPctY =
    ((Math.max(16, yOrigin - spanY * 0.68 - safeBufferTotal * 0.45 - 26)) / HEIGHT) * 100;

  const calloutPctX = Math.max(16, Math.min(82, (activeCalloutX / WIDTH) * 100));
  const calloutAbove = activeCalloutY - 48 >= 14;
  const calloutPctY = calloutAbove
    ? ((activeCalloutY - 48) / HEIGHT) * 100
    : ((activeCalloutY + 38) / HEIGHT) * 100;
  const timePutInPct = Math.min(100, Math.max(4, Math.round((safeElapsed / totalDays) * 100)));
  const scrubPlanned =
    activeScrubDay !== null
      ? Math.min(targetTotal, Math.round((activeScrubDay / Math.min(totalDays, targetTotal)) * targetTotal))
      : null;

  return (
    <div className={cn("pt-1 pb-1 transition-colors duration-200", className)}>
      {/* Hero Header: Big Monospace Progress + Corbel Status Pill */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-[34px] sm:text-[38px] leading-none font-semibold font-mono text-foreground">
                {displayedCount}
              </span>
              <span className="text-[16px] font-mono text-muted-foreground">
                / {targetTotal}
              </span>
            </div>

            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium tabular-nums border",
                isBehind
                  ? "border-destructive/35 bg-destructive/10 text-destructive"
                  : "border-primary/30 bg-primary/10 text-kinetic-ink",
              )}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full shrink-0",
                  isBehind ? "bg-destructive" : "bg-primary",
                )}
                aria-hidden="true"
              />
              <span>{deltaBadgeLabel}</span>
            </span>
          </div>

          <p className="text-[14px] font-medium text-muted-foreground truncate">
            {activeScrubDay !== null
              ? activeScrubDay === safeElapsed
                ? `Today (Day ${safeElapsed})`
                : activeScrubDay < safeElapsed
                  ? `Day ${activeScrubDay} · completed`
                  : `Day ${activeScrubDay} · planned`
              : statusHeadline}
          </p>
        </div>

        <span className="text-[20px] sm:text-[22px] font-mono font-semibold text-foreground tabular-nums shrink-0 pt-1">
          {displayedPct}%
        </span>
      </div>

      {/* Large Hero Trajectory Canvas */}
      <div className="mt-4 w-full touch-pan-y">
        <div className="relative w-full">
          {/* Plain-English Safe Zone tag */}
          <span
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 font-mono text-[11px] font-medium text-muted-foreground/85 whitespace-nowrap"
            style={{ left: `${coneLabelPctX}%`, top: `${coneLabelPctY}%` }}
          >
            Safe zone
          </span>

          {/* Corbel-style floating goal target pill anchored cleanly on left of ceiling line */}
          <span
            className="pointer-events-none absolute left-4 rounded-full border border-border bg-card px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground tabular-nums whitespace-nowrap"
            style={{ top: "calc(9.4% - 11px)" }}
          >
            Goal {targetTotal}d
          </span>

          {/* Crisp floating pill / multi-row dark tooltip when scrubbing */}
          {activeScrubDay !== null ? (
            <div
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-[12px] border border-border bg-card px-3 py-2 font-mono text-[11px] text-foreground tabular-nums whitespace-nowrap shadow-sm"
              style={{ left: `${calloutPctX}%`, top: `${Math.max(12, calloutPctY)}%` }}
            >
              <div className="font-semibold text-foreground">Day {activeScrubDay}</div>
              <div className="mt-1 flex items-center justify-between gap-4 text-muted-foreground">
                <span>Done</span>
                <span className="font-semibold text-kinetic-ink">{displayedCount}</span>
              </div>
              <div className="flex items-center justify-between gap-4 text-muted-foreground">
                <span>Plan</span>
                <span className="font-medium text-foreground">{scrubPlanned}</span>
              </div>
            </div>
          ) : (
            <span
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border border-border bg-card px-3 py-0.5 font-mono text-[12px] font-semibold text-foreground tabular-nums whitespace-nowrap"
              style={{ left: `${calloutPctX}%`, top: `${calloutPctY}%` }}
            >
              Today · {safeCompleted}
            </span>
          )}

          <svg
            ref={svgRef}
            width={WIDTH}
            height={HEIGHT}
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className={cn(
              "w-full h-auto aspect-[680/360] overflow-visible select-none",
              allowScrubbing ? "cursor-crosshair" : "cursor-default",
            )}
            role="img"
            aria-label={`Progress graph: ${safeCompleted} of ${targetTotal} steps done over ${safeElapsed} days, with ${daysLeft} days until finish`}
            onMouseMove={(e) => handleSvgScrub(e.clientX)}
            onMouseLeave={() => {
              setScrubX(null);
              lastMilestoneRef.current = null;
            }}
            onTouchStart={(e) => {
              if (e.touches.length !== 1) {
                touchDragRef.current = null;
                return;
              }
              const t = e.touches[0];
              touchDragRef.current = { startX: t.clientX, startY: t.clientY, axis: null };
            }}
            onTouchMove={(e) => {
              const touch = e.touches[0];
              const drag = touchDragRef.current;
              if (!touch || !drag) return;
              if (drag.axis === "y") return;
              if (drag.axis === null) {
                const nextAxis = resolveTouchDragAxis(
                  touch.clientX - drag.startX,
                  touch.clientY - drag.startY,
                );
                if (nextAxis === null) return;
                drag.axis = nextAxis;
                if (nextAxis === "y") {
                  setScrubX(null);
                  lastMilestoneRef.current = null;
                  return;
                }
              }
              if (e.cancelable) e.preventDefault();
              handleSvgScrub(touch.clientX);
            }}
            onTouchEnd={() => {
              touchDragRef.current = null;
              setScrubX(null);
              lastMilestoneRef.current = null;
            }}
            onTouchCancel={() => {
              touchDragRef.current = null;
              setScrubX(null);
              lastMilestoneRef.current = null;
            }}
          >
            <defs>
              <linearGradient id={areaGradId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.28} />
                <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id={coneGradId} x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.04} />
                <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.14} />
              </linearGradient>
              {/* Subtle Corbel-inspired diagonal hatch overlay for Safe Zone */}
              <pattern
                id={hatchPatternId}
                width="8"
                height="8"
                patternTransform="rotate(45 0 0)"
                patternUnits="userSpaceOnUse"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="8"
                  stroke="hsl(var(--primary))"
                  strokeOpacity={0.14}
                  strokeWidth="1.5"
                />
              </pattern>
            </defs>

            {/* Horizontal dashed goal ceiling line */}
            <line
              x1={xOrigin}
              y1={yGoal}
              x2={xGoal}
              y2={yGoal}
              stroke="hsl(var(--border))"
              strokeWidth={1}
              strokeDasharray="4 4"
            />

            {/* Safe zone corridor fill + hatch */}
            <path d={conePath} fill={`url(#${coneGradId})`} />
            <path d={conePath} fill={`url(#${hatchPatternId})`} />
            <path
              d={coneUpperEdge}
              fill="none"
              stroke="hsl(var(--primary))"
              strokeOpacity={0.24}
              strokeWidth={1}
              strokeDasharray="3 5"
            />
            <path
              d={coneLowerEdge}
              fill="none"
              stroke="hsl(var(--primary))"
              strokeOpacity={0.3}
              strokeWidth={1.25}
              strokeDasharray="3 5"
            />

            {/* Baseline + quarter ticks */}
            <line
              x1={xOrigin}
              y1={yOrigin}
              x2={xGoal}
              y2={yOrigin}
              stroke="hsl(var(--border))"
              strokeWidth={1}
              strokeLinecap="round"
            />
            {[0.25, 0.5, 0.75].map((frac) => {
              const tx = xOrigin + spanX * frac;
              return (
                <line
                  key={frac}
                  x1={tx}
                  y1={yOrigin - 3}
                  x2={tx}
                  y2={yOrigin + 3}
                  stroke="hsl(var(--border))"
                  strokeWidth={1}
                  strokeLinecap="round"
                />
              );
            })}

            {/* Center planned pace line */}
            <line
              x1={xOrigin}
              y1={yOrigin}
              x2={xOriginalGoal}
              y2={yGoal}
              stroke="hsl(var(--muted-foreground))"
              strokeOpacity={0.32}
              strokeWidth={1.25}
              strokeDasharray="5 6"
              strokeLinecap="round"
            />

            {/* Vertical guide separating time put in (left) from time left (right) */}
            <line
              x1={xCurrent}
              y1={yCurrent + 6}
              x2={xCurrent}
              y2={yOrigin}
              stroke="hsl(var(--primary))"
              strokeOpacity={0.36}
              strokeWidth={1}
              strokeDasharray="3 4"
              strokeLinecap="round"
            />

            {/* Emerald area fill under progress put in */}
            <motion.path
              d={areaFillPath}
              fill={`url(#${areaGradId})`}
              initial={shouldReduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.45, ease: TIS_EASINGS.exitDecel }}
            />

            {/* Smooth progress curve */}
            <motion.path
              d={smoothLinePath}
              fill="none"
              stroke={isBehind ? "hsl(var(--destructive))" : "hsl(var(--primary))"}
              strokeWidth={3.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={shouldReduceMotion ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.65, ease: TIS_EASINGS.exitDecel }}
            />

            {/* Logged step nodes along the curve */}
            {plotNodes.map((pt, idx) => (
              <circle
                key={`${idx}-${pt.x.toFixed(1)}`}
                cx={pt.x}
                cy={pt.y}
                r={3.25}
                fill="hsl(var(--card))"
                stroke="hsl(var(--primary))"
                strokeWidth={1.75}
                opacity={0.92}
              />
            ))}

            {/* Planned path forward from today toward finish */}
            {!isEstablishing && !isNearHorizonWithoutTarget && remainingCycleDays > 0 && (
              <>
                <line
                  x1={xCurrent}
                  y1={yCurrent}
                  x2={xGoal}
                  y2={projectedFinishY}
                  stroke={isBehind ? "hsl(var(--destructive))" : "hsl(var(--primary))"}
                  strokeOpacity={0.5}
                  strokeWidth={2}
                  strokeDasharray="5 6"
                  strokeLinecap="round"
                />
                <circle
                  cx={xGoal}
                  cy={projectedFinishY}
                  r={4.25}
                  fill="hsl(var(--card))"
                  stroke={isBehind ? "hsl(var(--destructive))" : "hsl(var(--primary))"}
                  strokeOpacity={0.85}
                  strokeWidth={2}
                />
              </>
            )}

            {/* Start anchor */}
            <circle
              cx={xOrigin}
              cy={yOrigin}
              r={3.5}
              fill="hsl(var(--muted-foreground))"
              opacity={0.6}
            />

            {/* Goal target ring at original target day */}
            <g transform={`translate(${xOriginalGoal}, ${yGoal})`}>
              <circle r={9} fill="hsl(var(--primary))" fillOpacity={0.14} />
              <circle
                r={4.5}
                fill="hsl(var(--card))"
                stroke="hsl(var(--foreground))"
                strokeOpacity={0.8}
                strokeWidth={2}
              />
            </g>

            {/* Live Today marker */}
            <g transform={`translate(${xCurrent}, ${yCurrent})`} opacity={scrubX !== null ? 0.45 : 1}>
              <circle
                r={13}
                fill={isBehind ? "hsl(var(--destructive))" : "hsl(var(--primary))"}
                fillOpacity={0.2}
              />
              <circle
                r={6.5}
                fill={isBehind ? "hsl(var(--destructive))" : "hsl(var(--primary))"}
                stroke="hsl(var(--card))"
                strokeWidth={2.5}
              />
            </g>

            {/* Interactive scrub hairline */}
            {scrubX !== null && (
              <g pointerEvents="none">
                <line
                  x1={scrubX}
                  y1={Math.max(14, coneTopAtOriginalGoal)}
                  x2={scrubX}
                  y2={yOrigin}
                  stroke="hsl(var(--foreground))"
                  strokeOpacity={0.35}
                  strokeWidth={1.25}
                  strokeDasharray="3 4"
                  strokeLinecap="round"
                />
                <circle
                  cx={scrubX}
                  cy={activeCalloutY}
                  r={6.5}
                  fill="hsl(var(--foreground))"
                  stroke="hsl(var(--card))"
                  strokeWidth={2.25}
                />
              </g>
            )}
          </svg>
        </div>

        {/* Time Put In vs. Time Left Split Bar + Pure Data Telemetry Strip (answers all graph questions via UI) */}
        <div className="mt-4 space-y-4 border-t border-border pt-4">
          <div className="space-y-2">
            <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-300"
                style={{ width: `${timePutInPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-3 text-[12px] font-mono tabular-nums">
              <span className="text-foreground font-medium">
                Day {safeElapsed} of {totalDays}
              </span>
              <span className="text-muted-foreground text-right">
                {daysLeft}d left
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 divide-x divide-border rounded-[16px] border border-border bg-card">
            <div className="px-3.5 py-3 min-w-0">
              <p className="text-[11px] font-medium text-muted-foreground">Put in</p>
              <p className="mt-1 font-mono text-[17px] font-semibold text-foreground tabular-nums">
                {safeElapsed}d
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-muted-foreground tabular-nums truncate">
                {safeCompleted} done
              </p>
            </div>

            <div className="px-3.5 py-3 min-w-0">
              <p className="text-[11px] font-medium text-muted-foreground">Till goal</p>
              <p className="mt-1 font-mono text-[17px] font-semibold text-foreground tabular-nums">
                {daysLeft}d
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-muted-foreground tabular-nums truncate">
                {finishDateLabel ?? "—"}
              </p>
            </div>

            <div className="px-3.5 py-3 min-w-0">
              <p className="text-[11px] font-medium text-muted-foreground">Pace</p>
              <p className="mt-1 font-mono text-[17px] font-semibold text-foreground tabular-nums">
                {weeklyRhythmLabel ?? "—"}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-muted-foreground tabular-nums truncate">
                1/day goal
              </p>
            </div>
          </div>
        </div>
      </div>

      {isNearHorizonWithoutTarget && (
        <div className="mt-3 flex items-center gap-2 rounded-[12px] bg-muted px-3.5 py-2.5 text-[13px] text-foreground">
          <AlertTriangle className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>Goal date arrived with steps left. Pick a new date in Profile.</span>
        </div>
      )}
    </div>
  );
}

import { useId, useRef, useState, useCallback, useMemo } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Info, AlertTriangle, HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { TIS_EASINGS } from "@/lib/motion-tokens";
import { triggerHaptic } from "@/lib/haptics";
import { resolveTouchDragAxis, type TouchAxisLock } from "@/lib/gestures";
import { useSvgFontUnits } from "@/hooks/useSvgFontUnits";
import { type TrajectoryPoint, type PaceStatus } from "@/lib/trajectory";

interface TrajectoryVisualizerProps {
  completedQuests: number;
  targetQuests?: number;
  elapsedDays?: number;
  daysRemaining?: number;
  isHorizonExpired?: boolean;
  actualPoints?: TrajectoryPoint[];
  bufferDaysRemaining?: number;
  paceRatio?: number;
  isOnTrack: boolean;
  paceStatus?: PaceStatus;
  usingBuffer?: boolean;
  goalLabel?: string;
  className?: string;
  cycleTotalDays?: number;
  horizonExtensionDays?: number;
  isEarlyArrival?: boolean;
}

interface Point {
  x: number;
  y: number;
}

const WIDTH = 680;
const HEIGHT = 264;

function getPointDay(
  pt: TrajectoryPoint,
  index: number,
  total: number,
  safeElapsed: number,
  nowMs: number,
): number {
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
 * so daily progress reads softly instead of sharp jagged polyline corners.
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
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const tension = 0.18;
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = Math.min(Math.max(p1.y + (p2.y - p0.y) * tension, Math.min(p1.y, p2.y)), Math.max(p1.y, p2.y));
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = Math.min(Math.max(p2.y - (p3.y - p1.y) * tension, Math.min(p1.y, p2.y)), Math.max(p1.y, p2.y));

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export function TrajectoryVisualizer({
  completedQuests,
  targetQuests = 90,
  elapsedDays = 1,
  actualPoints = [],
  paceRatio = 1.0,
  paceStatus,
  className,
  cycleTotalDays = 90,
}: TrajectoryVisualizerProps) {
  const areaGradId = useId();
  const shouldReduceMotion = useReducedMotion();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const fontUnits = useSvgFontUnits(svgRef, WIDTH, HEIGHT);

  const [scrubX, setScrubX] = useState<number | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const lastMilestoneRef = useRef<number | null>(null);
  const touchDragRef = useRef<{ startX: number; startY: number; axis: TouchAxisLock } | null>(null);

  const nowMs = useMemo(() => Date.now(), []);

  // Generous rounded padding so line caps & dots breathe cleanly
  const xOrigin = 44;
  const xGoal = 652;
  const spanX = xGoal - xOrigin;

  const yOrigin = 224;
  const yGoal = 38;
  const spanY = yOrigin - yGoal;

  const targetTotal = Math.max(1, targetQuests || 90);
  const totalDays = Math.max(1, cycleTotalDays || 90);
  const safeElapsed = Math.max(1, Math.min(totalDays, elapsedDays));
  const safeCompleted = Math.max(0, completedQuests);

  const xCurrent = xOrigin + (spanX * safeElapsed) / totalDays;
  const yCurrent = Math.max(yGoal - 10, yOrigin - (spanY * Math.min(targetTotal, safeCompleted)) / targetTotal);

  const isEstablishing = (paceStatus ?? (safeElapsed < 3 ? "establishing" : "nominal")) === "establishing";
  const isNearHorizonWithoutTarget = xCurrent >= xGoal - 10 && safeCompleted < targetTotal;

  // Soft target finish zone (±10% around the finish count)
  const zoneHeight = spanY * 0.10;
  const zoneTop = Math.max(16, yGoal - zoneHeight * 0.4);
  const zoneBottom = yGoal + zoneHeight;

  const effectiveDailyPace = typeof paceRatio === "number" && !isNaN(paceRatio) && paceRatio >= 0 ? paceRatio : 1.0;
  const remainingDays = Math.max(0, totalDays - safeElapsed);
  const projectedTotal = Math.min(targetTotal, Math.max(0, safeCompleted + effectiveDailyPace * remainingDays));
  const yForecast = Math.max(yGoal, yOrigin - (spanY * Math.min(targetTotal, projectedTotal)) / targetTotal);

  const sortedPoints = useMemo(() => {
    return [...actualPoints].sort((a, b) =>
      (a.timestamp || "").localeCompare(b.timestamp || "")
    );
  }, [actualPoints]);

  const { smoothLinePath, areaFillPath } = useMemo(() => {
    const pts: Point[] = [{ x: xOrigin, y: yOrigin }];

    if (sortedPoints.length > 0) {
      // Collapse duplicate x-buckets slightly so curves stay calm and monotonic
      const stride = Math.max(1, Math.floor(sortedPoints.length / 18));
      for (let i = 0; i < sortedPoints.length; i += stride) {
        const pt = sortedPoints[i];
        const ptDay = getPointDay(pt, i, sortedPoints.length, safeElapsed, nowMs);
        const px = xOrigin + (spanX * ptDay) / totalDays;
        const py = Math.max(yGoal - 10, yOrigin - (spanY * Math.min(targetTotal, pt.position)) / targetTotal);
        if (px > pts[pts.length - 1].x + 2) {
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
    return { smoothLinePath: line, areaFillPath: area };
  }, [sortedPoints, safeElapsed, totalDays, targetTotal, xOrigin, yOrigin, yGoal, spanX, spanY, xCurrent, yCurrent, nowMs]);

  // Scrubbing handlers
  const updateScrubFromClientX = useCallback(
    (clientX: number, targetWidth: number, targetLeft: number) => {
      const scale = WIDTH / targetWidth;
      const relX = (clientX - targetLeft) * scale;
      const clampedX = Math.max(xOrigin, Math.min(xGoal, relX));
      setScrubX(clampedX);

      const scrubDay = Math.round(((clampedX - xOrigin) / spanX) * totalDays);
      if (scrubDay % 15 === 0 && scrubDay !== lastMilestoneRef.current && scrubDay > 0) {
        triggerHaptic("light");
        lastMilestoneRef.current = scrubDay;
      }
    },
    [xOrigin, xGoal, spanX, totalDays],
  );

  const handleSvgScrub = useCallback(
    (clientX: number) => {
      if (!svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      if (!rect.width) return;
      updateScrubFromClientX(clientX, rect.width, rect.left);
    },
    [updateScrubFromClientX],
  );

  const activeScrubDay =
    scrubX !== null ? Math.round(((scrubX - xOrigin) / spanX) * totalDays) : null;

  const scrubValue = useMemo(() => {
    if (activeScrubDay === null) return null;
    if (activeScrubDay === safeElapsed) return safeCompleted;
    if (activeScrubDay < safeElapsed) {
      if (sortedPoints.length === 0) return Math.round((activeScrubDay / safeElapsed) * safeCompleted);
      let recorded = 0;
      for (let i = 0; i < sortedPoints.length; i++) {
        const pt = sortedPoints[i];
        const day = Math.floor(getPointDay(pt, i, sortedPoints.length, safeElapsed, nowMs));
        if (day <= activeScrubDay) recorded = pt.position;
      }
      return recorded;
    }
    return Math.min(targetTotal, Math.round((activeScrubDay / totalDays) * targetTotal));
  }, [activeScrubDay, safeElapsed, safeCompleted, sortedPoints, targetTotal, totalDays, nowMs]);

  const displayedCount = activeScrubDay !== null && scrubValue !== null ? scrubValue : safeCompleted;
  const displayedPct = Math.round((displayedCount / targetTotal) * 100);
  const xAxisLabels = useMemo(() => {
    if (totalDays <= 10) return [1, totalDays];
    const t1 = Math.max(2, Math.round(totalDays / 3));
    const t2 = Math.max(t1 + 1, Math.round((totalDays * 2) / 3));
    return [1, t1, t2, totalDays];
  }, [totalDays]);

  return (
    <div
      className={cn(
        "rounded-[20px] border border-border bg-card p-5 sm:p-6 transition-colors duration-200",
        className,
      )}
    >
      {/* Clean top bar: plain label + live scrub readout */}
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold tracking-tight text-foreground">
            {activeScrubDay !== null
              ? activeScrubDay === safeElapsed
                ? `Today (Day ${safeElapsed})`
                : activeScrubDay < safeElapsed
                  ? `Day ${activeScrubDay}`
                  : `Day ${activeScrubDay} plan`
              : "Your progress"}
          </h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground font-mono tabular-nums">
            {displayedCount} of {targetTotal} done
          </p>
        </div>

        <span className="text-[14px] font-mono font-semibold text-foreground tabular-nums shrink-0">
          {displayedPct}%
        </span>
      </div>

      {/* Smooth interactive progress chart */}
      <div className="relative mt-4 w-full touch-pan-y">
        <svg
          ref={svgRef}
          width={WIDTH}
          height={HEIGHT}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="w-full h-auto aspect-[680/264] overflow-visible select-none cursor-crosshair"
          role="img"
          aria-label={`Progress chart: ${safeCompleted} of ${targetTotal} completed across ${totalDays} days`}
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
              <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.22} />
              <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.01} />
            </linearGradient>
          </defs>

          {/* Soft horizontal guide lines + clean Y-axis numbers */}
          {[
            { y: yGoal, label: String(targetTotal) },
            { y: (yOrigin + yGoal) / 2, label: String(Math.round(targetTotal / 2)) },
            { y: yOrigin, label: "0" },
          ].map((tick) => (
            <g key={tick.label}>
              <line
                x1={xOrigin}
                y1={tick.y}
                x2={xGoal}
                y2={tick.y}
                stroke="hsl(var(--border))"
                strokeWidth={1}
                strokeDasharray={tick.y === yOrigin ? undefined : "4 6"}
                strokeLinecap="round"
              />
              <text
                x={xOrigin - 10}
                y={tick.y + 4}
                textAnchor="end"
                fontSize={fontUnits(12)}
                fontFamily="monospace"
                fill="hsl(var(--muted-foreground))"
              >
                {tick.label}
              </text>
            </g>
          ))}

          {/* Gentle rounded Goal Zone band near the top target */}
          <rect
            x={xOrigin}
            y={zoneTop}
            width={spanX}
            height={Math.max(12, zoneBottom - zoneTop)}
            rx={10}
            fill="hsl(var(--primary))"
            fillOpacity={0.07}
          />

          {/* Soft dashed Target Pace reference line */}
          <line
            x1={xOrigin}
            y1={yOrigin}
            x2={xGoal}
            y2={yGoal}
            stroke="hsl(var(--muted-foreground))"
            strokeOpacity={0.45}
            strokeWidth={1.75}
            strokeDasharray="6 6"
            strokeLinecap="round"
          />

          {/* Soft gradient area under actual progress curve */}
          <motion.path
            d={areaFillPath}
            fill={`url(#${areaGradId})`}
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45, ease: TIS_EASINGS.exitDecel }}
          />

          {/* Smooth emerald progress line (rounded caps & joins) */}
          <motion.path
            d={smoothLinePath}
            fill="none"
            stroke="hsl(var(--primary))"
            strokeWidth={3.25}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={shouldReduceMotion ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.65, ease: TIS_EASINGS.exitDecel }}
          />

          {/* Gentle projected path from today to goal */}
          {!isEstablishing && !isNearHorizonWithoutTarget && remainingDays > 0 && (
            <line
              x1={xCurrent}
              y1={yCurrent}
              x2={xGoal}
              y2={yForecast}
              stroke="hsl(var(--primary))"
              strokeOpacity={0.45}
              strokeWidth={2}
              strokeDasharray="5 6"
              strokeLinecap="round"
            />
          )}

          {/* Soft today marker */}
          <g transform={`translate(${xCurrent}, ${yCurrent})`}>
            <circle r={9} fill="hsl(var(--primary))" fillOpacity={0.18} />
            <circle
              r={5.5}
              fill="hsl(var(--primary))"
              stroke="hsl(var(--card))"
              strokeWidth={2.5}
            />
          </g>

          {/* Soft goal end marker */}
          <circle
            cx={xGoal}
            cy={yGoal}
            r={5}
            fill="hsl(var(--card))"
            stroke="hsl(var(--muted-foreground))"
            strokeOpacity={0.7}
            strokeWidth={2}
          />

          {/* Interactive drag cursor */}
          {scrubX !== null && (
            <g pointerEvents="none">
              <line
                x1={scrubX}
                y1={zoneTop}
                x2={scrubX}
                y2={yOrigin}
                stroke="hsl(var(--foreground))"
                strokeOpacity={0.35}
                strokeWidth={1.5}
                strokeDasharray="3 4"
                strokeLinecap="round"
              />
              <circle
                cx={scrubX}
                cy={Math.max(
                  yGoal - 10,
                  yOrigin - (spanY * Math.min(targetTotal, scrubValue ?? 0)) / targetTotal,
                )}
                r={5.5}
                fill="hsl(var(--foreground))"
                stroke="hsl(var(--card))"
                strokeWidth={2}
              />
            </g>
          )}
        </svg>
      </div>

      {/* Simple bottom day labels (evenly spaced) */}
      <div className="mt-2 flex justify-between text-[12px] font-mono text-muted-foreground pl-9 pr-2 tabular-nums">
        {xAxisLabels.map((d) => (
          <span key={d}>Day {d}</span>
        ))}
      </div>

      {isNearHorizonWithoutTarget && (
        <div className="mt-4 flex items-center gap-2 rounded-[12px] bg-muted px-3.5 py-2.5 text-[13px] text-foreground">
          <AlertTriangle className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>Target date reached with days left. Update your goal date in Profile.</span>
        </div>
      )}

      {/* Simple plain-English legend + gentle help link */}
      <div className="mt-4 pt-4 border-t border-border flex flex-wrap items-center justify-between gap-3 text-[13px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="inline-flex items-center gap-2">
            <span className="w-4 h-1 rounded-full bg-primary" aria-hidden="true" />
            <span>Your progress</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-4 border-t-2 border-dashed border-muted-foreground/60" aria-hidden="true" />
            <span>Target pace</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="size-3 rounded-[3px] bg-primary/15" aria-hidden="true" />
            <span>Goal zone</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-2 -my-2 -mr-2 rounded-full text-[13px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Info className="size-4" aria-hidden="true" />
          <span>How to read</span>
        </button>
      </div>

      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent className="max-w-sm p-5 space-y-4 rounded-[20px] border border-border bg-card">
          <div className="flex items-center gap-2">
            <HelpCircle className="size-4 text-kinetic-ink" aria-hidden="true" />
            <DialogTitle className="text-[16px] font-semibold text-foreground">
              How to read this chart
            </DialogTitle>
          </div>

          <div className="space-y-3 text-[14px] leading-relaxed text-muted-foreground">
            <p>
              <strong className="text-foreground">Green line:</strong> Total days you&apos;ve completed toward your goal so far.
            </p>
            <p>
              <strong className="text-foreground">Dashed line:</strong> Where you&apos;d be if you completed 1 step every day.
            </p>
            <p>
              <strong className="text-foreground">Shaded goal zone:</strong> A little wiggle room at the top so missing a day or two doesn&apos;t throw off your whole plan.
            </p>
            <p>
              Drag your finger across the chart to check past days or see your upcoming pace.
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => setGuideOpen(false)}
            className="w-full min-h-[44px] rounded-full text-[14px] font-medium"
          >
            Got it
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

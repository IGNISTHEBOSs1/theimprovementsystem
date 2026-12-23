import { useId } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface DashboardTrajectoryCardProps {
  projectedFinish: string;
  finishDeltaLabel: string;
  isPositiveDelta: boolean;
  elapsedDays: number;
  resolvedHorizonDays: number;
  bufferDaysRemaining: number;
  bufferDaysTotal: number;
  followThroughRate: number | null;
}

const ARC_TICK_COUNT = 28;
const ARC_START_DEG = -205;
const ARC_SWEEP_DEG = 230;
const ARC_CX = 140;
const ARC_CY = 122;
const ARC_INNER_R = 88;
const ARC_OUTER_R = 107;

export function DashboardTrajectoryCard({
  projectedFinish,
  finishDeltaLabel,
  isPositiveDelta,
  elapsedDays,
  resolvedHorizonDays,
  bufferDaysRemaining,
  bufferDaysTotal,
  followThroughRate,
}: DashboardTrajectoryCardProps) {
  const hatchId = useId().replace(/:/g, "");
  const safeHorizon = Math.max(1, resolvedHorizonDays);
  const progressRatio = Math.min(1, Math.max(0, elapsedDays / safeHorizon));
  const filledTicks = Math.round(progressRatio * ARC_TICK_COUNT);
  const activeTickIndex =
    filledTicks > 0 ? Math.min(ARC_TICK_COUNT - 1, filledTicks - 1) : 0;
  const safeBufferTotal = Math.max(1, bufferDaysTotal);
  const safeBufferRemaining = Math.max(0, Math.min(safeBufferTotal, bufferDaysRemaining));

  // Arc foot positions for quiet mono end-cap markers ("1" and horizon)
  const startRad = (ARC_START_DEG * Math.PI) / 180;
  const endRad = ((ARC_START_DEG + ARC_SWEEP_DEG) * Math.PI) / 180;
  const startLabelX = ARC_CX + Math.cos(startRad) * (ARC_OUTER_R + 6);
  const startLabelY = ARC_CY + Math.sin(startRad) * (ARC_OUTER_R + 6) + 16;
  const endLabelX = ARC_CX + Math.cos(endRad) * (ARC_OUTER_R + 6);
  const endLabelY = ARC_CY + Math.sin(endRad) * (ARC_OUTER_R + 6) + 16;

  return (
    <section
      aria-label="Trajectory projection and safety buffer"
      className="rounded-[20px] border border-border bg-card shadow-card p-5 sm:p-6"
    >
      {/* Header row */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[18px] font-semibold tracking-tight text-foreground leading-tight">
          Trajectory
        </h2>
        <Link
          to="/journey"
          className="inline-flex items-center gap-0.5 min-h-[44px] -my-2 -mr-1 px-1 text-[13px] font-medium text-kinetic-ink hover:underline whitespace-nowrap rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span>Curve</span>
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Tactile Dual-State Bezel Arc Gauge framing Projected Finish */}
      <div className="relative mt-2 mx-auto w-full max-w-[292px] aspect-[280/192]">
        <svg
          viewBox="0 0 280 192"
          className="w-full h-full overflow-visible"
          role="img"
          aria-label={`Cycle progress: ${elapsedDays} of ${safeHorizon} days elapsed`}
        >
          {Array.from({ length: ARC_TICK_COUNT }, (_, i) => {
            const angleDeg =
              ARC_START_DEG + (i / (ARC_TICK_COUNT - 1)) * ARC_SWEEP_DEG;
            const rad = (angleDeg * Math.PI) / 180;
            const isActive = i === activeTickIndex && filledTicks > 0;
            const isFilled = i < filledTicks;
            const innerR = isActive ? ARC_INNER_R - 2 : ARC_INNER_R;
            const outerR = isActive ? ARC_OUTER_R + 6 : ARC_OUTER_R;
            const x1 = ARC_CX + Math.cos(rad) * innerR;
            const y1 = ARC_CY + Math.sin(rad) * innerR;
            const x2 = ARC_CX + Math.cos(rad) * outerR;
            const y2 = ARC_CY + Math.sin(rad) * outerR;

            return (
              <line
                key={i}
                x1={x1.toFixed(2)}
                y1={y1.toFixed(2)}
                x2={x2.toFixed(2)}
                y2={y2.toFixed(2)}
                stroke={
                  isActive
                    ? "hsl(var(--primary))"
                    : isFilled
                      ? "hsl(var(--primary) / 0.72)"
                      : "hsl(var(--muted-foreground) / 0.22)"
                }
                strokeWidth={isActive ? "7" : "5.5"}
                strokeLinecap="round"
              />
            );
          })}

          {/* Subtle mono end-cap markers beneath the arc feet */}
          <text
            x={startLabelX.toFixed(1)}
            y={startLabelY.toFixed(1)}
            textAnchor="middle"
            className="fill-muted-foreground font-mono text-[11px]"
            aria-hidden="true"
          >
            1
          </text>
          <text
            x={endLabelX.toFixed(1)}
            y={endLabelY.toFixed(1)}
            textAnchor="middle"
            className="fill-muted-foreground font-mono text-[11px]"
            aria-hidden="true"
          >
            {safeHorizon}
          </text>
        </svg>

        <div className="absolute inset-x-0 bottom-7 flex flex-col items-center text-center pointer-events-none px-6">
          <span className="text-[12px] font-medium text-muted-foreground">
            Projected finish
          </span>
          <span className="mt-1 font-mono text-[32px] sm:text-[36px] font-semibold tracking-tight text-foreground leading-none tabular-nums">
            {projectedFinish}
          </span>
          <span
            className={cn(
              "mt-2.5 inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-mono font-medium leading-tight",
              isPositiveDelta
                ? "border-primary/35 bg-primary/10 text-kinetic-ink"
                : "border-border bg-muted text-muted-foreground",
            )}
          >
            {finishDeltaLabel}
          </span>
        </div>
      </div>

      {/* 2-Column Hairline Stat Strip (no duplicate flex readout) */}
      <div className="mt-3 pt-4 border-t border-border/60 grid grid-cols-2 divide-x divide-border/60 text-center">
        <div className="px-2">
          <div className="font-mono text-[18px] font-semibold text-foreground tabular-nums leading-tight">
            {elapsedDays}
            <span className="text-[12px] font-normal text-muted-foreground">
              /{safeHorizon}
            </span>
          </div>
          <div className="text-[12px] text-muted-foreground mt-1">Cycle</div>
        </div>
        <div className="px-2">
          <div className="font-mono text-[18px] font-semibold text-foreground tabular-nums leading-tight">
            {followThroughRate !== null ? `${followThroughRate}%` : "—"}
          </div>
          <div className="text-[12px] text-muted-foreground mt-1">Follow-through</div>
        </div>
      </div>

      {/* Safety Buffer Segmented Capsule Bank (1 capsule == 1 flex day) */}
      <div className="mt-5 pt-4 border-t border-border/60">
        <div className="flex items-baseline justify-between gap-2 mb-2.5">
          <span className="text-[13px] font-medium text-foreground">
            Buffer
          </span>
          <span className="font-mono text-[12px] font-semibold text-kinetic-ink tabular-nums">
            {safeBufferRemaining}/{safeBufferTotal}
          </span>
        </div>

        {/* SVG Hatch definition for used buffer capsules */}
        <svg className="sr-only" width="0" height="0" aria-hidden="true">
          <defs>
            <pattern
              id={hatchId}
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="6"
                stroke="hsl(var(--foreground) / 0.16)"
                strokeWidth="2"
              />
            </pattern>
          </defs>
        </svg>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="img"
          aria-label={`${safeBufferRemaining} of ${safeBufferTotal} flex buffer days remaining`}
        >
          {Array.from({ length: safeBufferTotal }, (_, index) => {
            const isRemaining = index < safeBufferRemaining;
            return (
              <span
                key={index}
                className={cn(
                  "h-6 rounded-[4px] overflow-hidden transition-colors duration-150",
                  safeBufferTotal <= 12
                    ? "flex-1 min-w-[10px]"
                    : "w-3",
                  isRemaining ? "bg-primary" : "bg-muted border border-border/60",
                )}
              >
                {!isRemaining && (
                  <svg className="w-full h-full block" aria-hidden="true">
                    <rect width="100%" height="100%" fill={`url(#${hatchId})`} />
                  </svg>
                )}
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
}

import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { useSafeReducedMotion } from "@/lib/useSafeReducedMotion";
import { useSvgFontUnits } from "@/hooks/useSvgFontUnits";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { cn } from "@/lib/utils";

type PreviewScenario = "steady" | "disrupted";

const STEADY_PATH = "M 24 128 Q 140 88 296 28";
const DISRUPTED_PATH = "M 24 128 C 76 112 104 96 132 102 C 166 108 214 66 296 36";

/**
 * Interactive 90-day trajectory and ±10% buffer cone preview for the desktop
 * Auth showcase pane, demonstrating how off-days stay inside the safety margin.
 */
export function TrajectoryPreview() {
  const [scenario, setScenario] = useState<PreviewScenario>("steady");
  const prefersReduced = useSafeReducedMotion();
  const isDisrupted = scenario === "disrupted";
  const svgRef = useRef<SVGSVGElement>(null);
  const fontUnits = useSvgFontUnits(svgRef, 320, 148);

  return (
    <div className="milled-slab rounded-[20px] border border-border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[15px] font-semibold text-foreground tracking-tight">
            90-Day Buffer Cone
          </p>
          <p className="text-[12px] text-muted-foreground tabular-nums mt-0.5">
            {isDisrupted ? "2 off-days, 7 of 9 flex days left" : "Steady pace, 9 flex days ready"}
          </p>
        </div>

        <div
          role="group"
          aria-label="Preview scenario"
          className="inline-flex rounded-[12px] bg-muted p-1 gap-1 shrink-0 border border-border"
        >
          {(
            [
              { id: "steady", label: "Steady" },
              { id: "disrupted", label: "2 Off-Days" },
            ] as const
          ).map((option) => {
            const active = scenario === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => setScenario(option.id)}
                className={cn(
                  "relative min-h-[44px] px-3.5 rounded-[12px] text-[13px] font-medium transition-colors cursor-pointer active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "text-foreground font-semibold"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {active && (
                  <motion.div
                    layoutId="preview-scenario-pill"
                    className="absolute inset-0 rounded-[12px] bg-card border border-border"
                    transition={prefersReduced ? { duration: 0.01 } : TIS_SPRINGS.snap}
                  />
                )}
                <span className="relative z-10">{option.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="pt-1">
        <svg
          ref={svgRef}
          width={320}
          height={148}
          viewBox="0 0 320 148"
          className="w-full h-auto aspect-[320/148] overflow-visible"
          role="img"
          aria-label={
            isDisrupted
              ? "Trajectory line dips briefly for 2 off-days while staying inside the ±10% safety cone toward Day 90"
              : "Steady trajectory line advancing through the ±10% safety cone toward Day 90"
          }
        >
          <defs>
            <linearGradient id="authConeFill" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="hsl(var(--kinetic-emerald))" stopOpacity="0.04" />
              <stop offset="100%" stopColor="hsl(var(--kinetic-emerald))" stopOpacity="0.22" />
            </linearGradient>
          </defs>

          {/* Baseline Grid */}
          <line
            x1="24"
            y1="128"
            x2="296"
            y2="128"
            stroke="currentColor"
            strokeOpacity="0.14"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {/* ±10% Buffer Cone */}
          <polygon points="24,128 296,14 296,62 24,128" fill="url(#authConeFill)" />
          <path
            d="M 24 128 L 296 14 M 24 128 L 296 62"
            stroke="hsl(var(--kinetic-emerald))"
            strokeOpacity="0.45"
            strokeWidth="1.25"
            strokeDasharray="4 4"
            fill="none"
          />

          {/* Trajectory Curve */}
          <motion.path
            initial={{ d: STEADY_PATH }}
            d={isDisrupted ? DISRUPTED_PATH : STEADY_PATH}
            fill="none"
            stroke="hsl(var(--kinetic-emerald))"
            strokeWidth="2.75"
            strokeLinecap="round"
            animate={{ d: isDisrupted ? DISRUPTED_PATH : STEADY_PATH }}
            transition={
              prefersReduced
                ? { duration: 0.01 }
                : { duration: 0.3, ease: [0.16, 1, 0.3, 1] }
            }
          />

          {/* Disruption dip marker */}
          <motion.circle
            cx="132"
            cy="102"
            r="4"
            fill="hsl(var(--warning))"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: isDisrupted ? 1 : 0, scale: isDisrupted ? 1 : 0.5 }}
            transition={prefersReduced ? { duration: 0.01 } : { duration: 0.2 }}
          />

          {/* Origin & Target Endcaps */}
          <circle cx="24" cy="128" r="3.5" fill="hsl(var(--kinetic-emerald))" opacity="0.65" />
          <motion.circle
            initial={{ cy: 28 }}
            cx="296"
            cy={isDisrupted ? 36 : 28}
            r="4.5"
            fill="hsl(var(--kinetic-emerald))"
            animate={{ cy: isDisrupted ? 36 : 28 }}
            transition={prefersReduced ? { duration: 0.01 } : { duration: 0.3 }}
          />

          <text
            x="24"
            y="143"
            fill="hsl(var(--muted-foreground))"
            fontSize={fontUnits(12)}
            fontFamily="monospace"
          >
            Day 1
          </text>
          <text
            x="148"
            y="143"
            fill="hsl(var(--muted-foreground))"
            fontSize={fontUnits(12)}
            fontFamily="monospace"
          >
            Day 45
          </text>
          <text
            x="266"
            y="143"
            fill="hsl(var(--muted-foreground))"
            fontSize={fontUnits(12)}
            fontFamily="monospace"
          >
            Day 90
          </text>
        </svg>
      </div>

      <div className="flex items-center justify-between text-[13px] pt-2 border-t border-border/50">
        <span className="text-muted-foreground">Status</span>
        <span
          role="status"
          className="inline-flex items-center gap-1.5 rounded-full bg-kinetic/10 px-2.5 py-1 font-semibold text-kinetic-ink tabular-nums"
        >
          <span className="size-1.5 rounded-full bg-kinetic" aria-hidden="true" />
          {isDisrupted ? "Inside ±10% buffer (no reset)" : "On pace (target locked)"}
        </span>
      </div>
    </div>
  );
}

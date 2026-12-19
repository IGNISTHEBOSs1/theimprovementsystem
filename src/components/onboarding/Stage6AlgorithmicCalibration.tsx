// src/components/onboarding/Stage6AlgorithmicCalibration.tsx
import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";
import { OnboardingState } from "./types";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { useSafeReducedMotion } from "@/lib/useSafeReducedMotion";
import { useSvgFontUnits } from "@/hooks/useSvgFontUnits";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Stage6Props {
  state: OnboardingState;
  onComplete: () => void;
}

type CalibrationScenario = "steady" | "disrupted";

const STEADY_CURVE = "M 28 150 Q 175 104 332 55";
const DISRUPTED_CURVE = "M 28 150 C 90 132 122 114 152 120 C 194 128 242 84 332 64";

export function Stage6AlgorithmicCalibration({ state, onComplete }: Stage6Props) {
  const prefersReduced = useSafeReducedMotion();
  const [calibrated, setCalibrated] = useState<boolean>(prefersReduced);
  const [scenario, setScenario] = useState<CalibrationScenario>("steady");
  const routineCount = state.supportingRoutines.length;
  const isDisrupted = scenario === "disrupted";
  const svgRef = useRef<SVGSVGElement>(null);
  const fontUnits = useSvgFontUnits(svgRef, 350, 180);

  useEffect(() => {
    if (prefersReduced) {
      setCalibrated(true);
      return;
    }

    triggerHaptic.light();
    soundEngine.playNavigation();

    const timer = setTimeout(() => {
      setCalibrated(true);
      triggerHaptic.success();
      soundEngine.playLockIn();
    }, 1150);

    return () => clearTimeout(timer);
  }, [prefersReduced]);

  return (
    <div className="flex-1 flex flex-col justify-between min-w-0 py-2 gap-5">
      <div className="flex-1 flex flex-col items-center justify-center gap-6 text-center">
        {/* Focused Title & Calibrated Context */}
        <div className="space-y-1.5 max-w-sm mx-auto">
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground leading-tight text-balance">
            {calibrated ? "Your trajectory is ready" : "Calibrating your 90-day plan"}
          </h2>
          <p
            role="status"
            className={cn(
              "text-[13px] sm:text-sm font-medium transition-colors",
              calibrated ? "text-kinetic-ink" : "text-muted-foreground",
            )}
          >
            {isDisrupted
              ? "2 off-days use 2 flex days. Target stays locked."
              : calibrated
                ? `Anchored to ${state.timezone || state.utcOffset} with ${routineCount} daily ${
                    routineCount === 1 ? "routine" : "routines"
                  }.`
                : `Anchoring to ${state.timezone || state.utcOffset}…`}
          </p>
        </div>

        {/* Interactive Trajectory & Buffer Cone Card */}
        <div className="w-full rounded-[20px] border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-foreground text-left">
              Test your ±10% buffer
            </span>

            <div
              role="group"
              aria-label="Test buffer scenario"
              className="inline-flex rounded-[12px] border border-border bg-muted p-1 gap-1 shrink-0"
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
                    onClick={() => {
                      triggerHaptic.light();
                      soundEngine.playTap();
                      setScenario(option.id);
                    }}
                    className={cn(
                      "relative min-h-[44px] px-3 rounded-[12px] text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "text-foreground font-semibold"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {active && (
                      <motion.div
                        layoutId="calibration-scenario-pill"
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

          <div className="relative h-48 sm:h-56 w-full">
            <svg
              ref={svgRef}
              width={350}
              height={180}
              className="w-full h-full aspect-[350/180] overflow-visible"
              viewBox="0 0 350 180"
              role="img"
              aria-label={
                isDisrupted
                  ? "90-day trajectory dipping for 2 off-days inside the ±10% buffer cone"
                  : "90-day trajectory advancing inside the ±10% buffer cone"
              }
            >
              <defs>
                <linearGradient id="bufferGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="hsl(var(--kinetic-emerald))" stopOpacity="0.04" />
                  <stop offset="100%" stopColor="hsl(var(--kinetic-emerald))" stopOpacity="0.22" />
                </linearGradient>
              </defs>

              <line
                x1="28"
                y1="150"
                x2="332"
                y2="150"
                stroke="currentColor"
                strokeOpacity="0.14"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <line
                x1="28"
                y1="20"
                x2="28"
                y2="150"
                stroke="currentColor"
                strokeOpacity="0.14"
                strokeWidth="1"
              />

              <text
                x="24"
                y="168"
                fill="hsl(var(--muted-foreground))"
                fontSize={fontUnits(12)}
                fontFamily="monospace"
              >
                Day 1
              </text>
              <text
                x="164"
                y="168"
                fill="hsl(var(--muted-foreground))"
                fontSize={fontUnits(12)}
                fontFamily="monospace"
              >
                Day 45
              </text>
              <text
                x="302"
                y="168"
                fill="hsl(var(--muted-foreground))"
                fontSize={fontUnits(12)}
                fontFamily="monospace"
              >
                Day 90
              </text>

              {/* Buffer Cone Envelope */}
              <motion.polygon
                initial={prefersReduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={prefersReduced ? { duration: 0.01 } : { duration: 0.6, ease: "easeOut" }}
                points="28,150 332,24 332,86 28,150"
                fill="url(#bufferGradient)"
              />

              <motion.path
                d="M 28 150 L 332 24 M 28 150 L 332 86"
                stroke="hsl(var(--kinetic-emerald))"
                strokeWidth="1.2"
                strokeDasharray="4 4"
                strokeOpacity="0.55"
                initial={prefersReduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={prefersReduced ? { duration: 0.01 } : { duration: 0.5 }}
              />

              {/* Main Trajectory Curve */}
              <motion.path
                d={isDisrupted ? DISRUPTED_CURVE : STEADY_CURVE}
                fill="none"
                stroke="hsl(var(--kinetic-emerald))"
                strokeWidth="3"
                strokeLinecap="round"
                initial={
                  prefersReduced
                    ? { pathLength: 1, d: STEADY_CURVE }
                    : { pathLength: 0, d: STEADY_CURVE }
                }
                animate={{
                  pathLength: 1,
                  d: isDisrupted ? DISRUPTED_CURVE : STEADY_CURVE,
                }}
                transition={
                  prefersReduced
                    ? { duration: 0.01 }
                    : { duration: 0.85, ease: [0.16, 1.0, 0.3, 1.0] }
                }
              />

              {/* Off-day buffer marker */}
              <motion.circle
                cx="152"
                cy="120"
                r="4.5"
                fill="hsl(var(--warning))"
                initial={false}
                animate={{ opacity: isDisrupted ? 1 : 0, scale: isDisrupted ? 1 : 0.5 }}
                transition={prefersReduced ? { duration: 0.01 } : { duration: 0.2 }}
              />

              {/* Origin & Target Endcaps */}
              <circle cx="28" cy="150" r="4" fill="hsl(var(--kinetic-emerald))" />
              <motion.circle
                initial={{ cy: 55 }}
                cx="332"
                cy={isDisrupted ? 64 : 55}
                r="5"
                fill="hsl(var(--kinetic-emerald))"
                animate={{ cy: isDisrupted ? 64 : 55 }}
                transition={prefersReduced ? { duration: 0.01 } : TIS_SPRINGS.settle}
              />
            </svg>
          </div>
        </div>

        {/* Single Essential Summary */}
        <p className="text-xs sm:text-sm font-medium text-muted-foreground tabular-nums">
          <span className="text-foreground font-semibold">90 days</span>
          {" · "}
          <span className="text-kinetic-ink font-semibold">
            {isDisrupted ? "7 of 9 flex days left" : "9 flex days"}
          </span>
          {" · "}
          <span className="text-foreground font-semibold">
            1 Focus + {routineCount} {routineCount === 1 ? "routine" : "routines"}
          </span>
        </p>
      </div>

      {/* Primary Action Always Available (No Hostage Wait) */}
      <div className="pt-2">
        <Button
          type="button"
          size="lg"
          onClick={() => {
            triggerHaptic.heavy();
            soundEngine.playNavigation();
            onComplete();
          }}
          className="w-full min-h-[50px] rounded-2xl text-sm font-semibold"
        >
          <span>Continue</span>
          <ArrowRight className="size-4 stroke-[2.5]" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

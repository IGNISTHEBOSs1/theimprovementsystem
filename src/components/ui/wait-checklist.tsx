import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { TIS_EASINGS } from "@/lib/motion-tokens";

export interface AnimatedCheckmarkProps {
  className?: string;
  strokeWidth?: number;
}

/**
 * Self-drawing SVG checkmark (ring closes + tick draws along pathLength).
 */
export function AnimatedCheckmark({
  className,
  strokeWidth = 2.75,
}: AnimatedCheckmarkProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={cn("size-3.5 shrink-0", className)}
      aria-hidden="true"
    >
      <motion.path
        d="M3.5 8.5L6.5 11.5L12.5 4.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={shouldReduceMotion ? false : { pathLength: 0, opacity: 0.4 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.24, ease: TIS_EASINGS.exitDecel }}
      />
    </svg>
  );
}

export interface WaitChecklistProps {
  steps: readonly string[];
  active?: boolean;
  stepIntervalMs?: number;
  compact?: boolean;
  className?: string;
  label?: string;
}

/**
 * Deterministic progressive step checklist (Labor Illusion) for loading screens
 * and async action waits. Never displays bare spinners without progress context.
 */
export function WaitChecklist({
  steps,
  active = true,
  stepIntervalMs,
  compact = false,
  className,
  label = "System progress",
}: WaitChecklistProps) {
  const shouldReduceMotion = useReducedMotion();
  const safeSteps = steps.length > 0 ? steps : ["Working on it"];
  const intervalMs = stepIntervalMs ?? (compact ? 480 : 680);
  const stepsKey = safeSteps.join("|");
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (!active) {
      setCurrentIndex(0);
      return;
    }
    setCurrentIndex(0);
    if (safeSteps.length <= 1) return;

    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev < safeSteps.length - 1 ? prev + 1 : prev));
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [active, intervalMs, safeSteps.length, stepsKey]);

  const checklistBody = (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${label}: ${safeSteps[currentIndex]}`}
      className={cn(
        compact
          ? "w-full pt-1.5 text-left"
          : "w-fit max-w-[260px] mx-auto text-left",
        className,
      )}
    >
      <ul className={compact ? "space-y-1.5" : "space-y-2"}>
        {safeSteps.map((step, index) => {
          const isDone = index < currentIndex;
          const isCurrent = index === currentIndex;

          return (
            <motion.li
              key={`${step}-${index}`}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.16,
                delay: shouldReduceMotion ? 0 : Math.min(index, 4) * 0.03,
                ease: TIS_EASINGS.exitDecel,
              }}
              className="flex items-center gap-2.5 min-w-0"
            >
              <span
                className="size-4 flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                {isDone ? (
                  <AnimatedCheckmark className="size-3.5 text-kinetic-ink" strokeWidth={2.75} />
                ) : isCurrent ? (
                  <Loader2 className="size-3.5 animate-spin text-kinetic-ink" />
                ) : (
                  <span className="size-1 rounded-full bg-muted-foreground/45" />
                )}
              </span>

              <span
                className={cn(
                  "leading-snug truncate transition-colors duration-150",
                  compact ? "text-[12.5px]" : "text-[13px]",
                  isDone
                    ? "text-foreground/75 font-normal"
                    : isCurrent
                      ? "text-foreground font-medium"
                      : "text-muted-foreground/55 font-normal",
                )}
              >
                {step}
              </span>
            </motion.li>
          );
        })}
      </ul>
    </div>
  );

  if (compact) {
    return (
      <div
        data-open={active ? "true" : undefined}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-200 ease-in-out",
          active ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0 pointer-events-none",
        )}
        aria-hidden={!active}
      >
        <div className="min-h-0 overflow-hidden">
          {active ? checklistBody : null}
        </div>
      </div>
    );
  }

  return checklistBody;
}

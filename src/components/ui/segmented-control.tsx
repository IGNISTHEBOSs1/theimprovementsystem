import * as React from "react";
import { motion } from "framer-motion";
import { useSafeReducedMotion } from "@/lib/useSafeReducedMotion";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { cn } from "@/lib/utils";

export interface SegmentedControlOption<T extends string> {
  value: T;
  label?: React.ReactNode;
  icon?: React.ReactNode;
  count?: number;
  disabled?: boolean;
  ariaLabel?: string;
  title?: string;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedControlOption<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  ariaLabel: string;
  /** Semantic role: "tablist" for section/page switchers, "radiogroup" for form choices. */
  kind?: "tablist" | "radiogroup";
  /** Full-width equal grid columns vs intrinsic inline sizing. */
  fullWidth?: boolean;
  className?: string;
}

/**
 * Canonical pill-shaped segmented slider shared across the app (Navbar, Home,
 * Tasks, New/Edit Task, Auth, and Preview). Ensures one uniform capsule track
 * and spring-settled sliding thumb across every view switcher.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  ariaLabel,
  kind = "tablist",
  fullWidth = true,
  className,
}: SegmentedControlProps<T>) {
  const prefersReduced = useSafeReducedMotion();
  const itemRole = kind === "radiogroup" ? "radio" : "tab";

  return (
    <div
      role={kind}
      aria-label={ariaLabel}
      data-prevent-swipe
      className={cn(
        "relative isolate rounded-full border border-border bg-muted p-1",
        fullWidth ? "grid gap-1 w-full" : "inline-flex items-center gap-1 shrink-0",
        className,
      )}
      style={
        fullWidth
          ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }
          : undefined
      }
    >
      {options.map((option) => {
        const active = option.value === value;
        const disabled = Boolean(option.disabled);

        return (
          <button
            key={option.value}
            type="button"
            role={itemRole}
            aria-selected={itemRole === "tab" ? active : undefined}
            aria-checked={itemRole === "radio" ? active : undefined}
            aria-label={option.ariaLabel}
            title={option.title}
            disabled={disabled}
            onClick={() => {
              if (!disabled) onChange(option.value);
            }}
            className={cn(
              "relative z-10 min-h-[44px] rounded-full px-3.5 py-2 flex items-center justify-center gap-2 text-[13px] sm:text-[14px] font-medium tracking-tight whitespace-nowrap transition-colors duration-150 select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed",
              active ? "text-foreground font-semibold" : "text-muted-foreground hover:text-foreground",
              !option.label && option.icon && "min-w-[44px] px-2.5",
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                aria-hidden="true"
                transition={prefersReduced ? { duration: 0.01 } : TIS_SPRINGS.settle}
                className="absolute inset-0 -z-10 rounded-full bg-card-elevated border border-border shadow-2xs"
              />
            )}
            {option.icon}
            {option.label !== undefined && <span className="truncate">{option.label}</span>}
            {option.count !== undefined && option.count > 0 && (
              <span
                className={cn(
                  "font-mono text-[12px] tabular-nums shrink-0",
                  active ? "text-kinetic-ink" : "text-muted-foreground",
                )}
              >
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

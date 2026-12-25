import { cn } from "@/lib/utils";
import type { MatrixDayCell } from "./activityData";

interface DashboardActivityCardProps {
  cells: MatrixDayCell[];
}

const WEEKDAY_HEADERS = ["M", "T", "W", "T", "F", "S", "S"] as const;

/**
 * Frosted-glass 28-day activity calendar with tactile rounded-square glass tiles.
 */
export function DashboardActivityCard({ cells }: DashboardActivityCardProps) {
  return (
    <section
      aria-label="Last 28 days"
      className="relative overflow-hidden rounded-[24px] border border-foreground/[0.14] dark:border-foreground/[0.16] bg-card/55 dark:bg-card/40 backdrop-blur-2xl backdrop-saturate-[160%] shadow-[inset_0_1px_0_0_hsl(var(--card)/0.95),inset_0_0_0_1px_hsl(var(--foreground)/0.03),0_22px_56px_-22px_hsl(var(--foreground)/0.18)] dark:shadow-[inset_0_1px_0_0_hsl(var(--foreground)/0.22),inset_0_0_0_1px_hsl(var(--foreground)/0.04),0_26px_64px_-22px_hsl(var(--background)/0.92)] p-5 sm:p-6 min-w-0"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-foreground/[0.22] dark:via-foreground/[0.34] to-transparent"
      />
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[16px] font-semibold tracking-tight text-foreground">
          28 days
        </h2>
        <span className="font-mono text-[11px] text-muted-foreground">
          Last 4 weeks
        </span>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-2">
        {WEEKDAY_HEADERS.map((label, idx) => (
          <span
            key={idx}
            className="text-[10px] font-mono font-medium text-muted-foreground/75 text-center leading-none pb-0.5"
            aria-hidden="true"
          >
            {label}
          </span>
        ))}

        {cells.map((cell) => {
          const level = cell.isFuture
            ? "future"
            : cell.count === 0
              ? "none"
              : cell.hasFocus || cell.count >= 2
                ? "high"
                : "low";

          return (
            <span
              key={cell.dateStr}
              title={cell.label}
              aria-label={cell.label}
              className={cn(
                "w-full aspect-square rounded-[8px] transition-colors duration-150",
                level === "future" &&
                  "border border-dashed border-foreground/[0.12] bg-transparent",
                level === "none" &&
                  "border border-foreground/[0.06] bg-foreground/[0.06] dark:bg-foreground/[0.05]",
                level === "low" &&
                  "border border-foreground/[0.10] bg-foreground/[0.26] dark:bg-foreground/[0.24] shadow-[inset_0_1px_0_0_hsl(var(--foreground)/0.16)]",
                level === "high" &&
                  "bg-foreground/90 shadow-[inset_0_1px_0_0_hsl(var(--card)/0.35)]",
                cell.isToday &&
                  "ring-[1.5px] ring-foreground ring-offset-2 ring-offset-card",
              )}
            />
          );
        })}
      </div>

      <div className="mt-4 pt-3.5 border-t border-foreground/[0.07] flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] border border-foreground/[0.08] bg-foreground/[0.06]" aria-hidden="true" />
          <span>None</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] border border-foreground/[0.10] bg-foreground/[0.26]" aria-hidden="true" />
          <span>Routine</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-foreground/90" aria-hidden="true" />
          <span>Focus / 2+</span>
        </span>
      </div>
    </section>
  );
}

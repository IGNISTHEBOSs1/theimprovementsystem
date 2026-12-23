import { cn } from "@/lib/utils";
import type { MatrixDayCell } from "./activityData";

interface DashboardActivityCardProps {
  cells: MatrixDayCell[];
}

const WEEKDAY_HEADERS = ["M", "T", "W", "T", "F", "S", "S"] as const;

/**
 * Open-canvas 28-day rounded-square activity grid (no outer card border).
 */
export function DashboardActivityCard({ cells }: DashboardActivityCardProps) {
  return (
    <section aria-label="Last 28 days" className="min-w-0">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[16px] font-semibold tracking-tight text-foreground">
          28 days
        </h2>
        <div className="flex flex-wrap items-center justify-end gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span className="size-2.5 rounded-[3px] bg-muted/80 border border-border/60" aria-hidden="true" />
            <span>None</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2.5 rounded-[3px] bg-primary/25 border border-primary/45" aria-hidden="true" />
            <span>Routine</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2.5 rounded-[3px] bg-primary" aria-hidden="true" />
            <span>Focus / 2+</span>
          </span>
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-7 gap-1.5 text-center">
        {WEEKDAY_HEADERS.map((label, idx) => (
          <span
            key={idx}
            className="text-[11px] font-mono font-medium text-muted-foreground/80 leading-none pb-1"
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
            <div key={cell.dateStr} className="flex items-center justify-center">
              <span
                title={cell.label}
                aria-label={cell.label}
                className={cn(
                  "w-full max-w-[38px] aspect-square rounded-[7px] flex items-center justify-center font-mono text-[11px] tabular-nums transition-colors duration-150",
                  level === "future" &&
                    "border border-dashed border-border/55 bg-transparent text-muted-foreground/35",
                  level === "none" &&
                    "bg-muted/80 border border-border/45 text-muted-foreground/75",
                  level === "low" &&
                    "bg-primary/25 border border-primary/45 text-kinetic-ink font-medium",
                  level === "high" &&
                    "bg-primary text-primary-foreground font-semibold",
                  cell.isToday &&
                    "ring-[1.5px] ring-foreground/90 ring-offset-2 ring-offset-background",
                )}
              >
                {cell.dayNumber}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

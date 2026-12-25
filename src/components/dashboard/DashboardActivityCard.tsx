import { cn } from "@/lib/utils";
import type { MatrixDayCell } from "./activityData";

interface DashboardActivityCardProps {
  cells: MatrixDayCell[];
}

const WEEKDAY_HEADERS = ["M", "T", "W", "T", "F", "S", "S"] as const;

/**
 * Open 28-day activity grid sitting directly on the page (no extra card box).
 */
export function DashboardActivityCard({ cells }: DashboardActivityCardProps) {
  return (
    <section aria-label="Last 28 days" className="px-1 pt-2 min-w-0">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[16px] font-semibold tracking-tight text-foreground">
          28 days
        </h2>
        <span className="font-mono text-[12px] text-muted-foreground">
          Last 4 weeks
        </span>
      </div>

      <div className="mt-3.5 grid grid-cols-7 gap-2">
        {WEEKDAY_HEADERS.map((label, idx) => (
          <span
            key={idx}
            className="text-[11px] font-mono font-medium text-muted-foreground text-center leading-none pb-0.5"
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
                  "border border-dashed border-muted-foreground/30 bg-transparent",
                level === "none" && "bg-muted/80",
                level === "low" && "bg-foreground/30",
                level === "high" && "bg-primary",
                cell.isToday &&
                  "ring-[1.5px] ring-foreground ring-offset-2 ring-offset-background",
              )}
            />
          );
        })}
      </div>

      <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-muted/80" aria-hidden="true" />
          <span>None</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-foreground/30" aria-hidden="true" />
          <span>1 routine</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-primary" aria-hidden="true" />
          <span>Focus done, or 2+ routines</span>
        </span>
      </div>
    </section>
  );
}

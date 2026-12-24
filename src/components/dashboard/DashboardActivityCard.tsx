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
            <span className="size-2.5 rounded-[3px] bg-muted/75 border border-border/50" aria-hidden="true" />
            <span>None</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2.5 rounded-[3px] bg-foreground/25 border border-foreground/15" aria-hidden="true" />
            <span>Routine</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2.5 rounded-[3px] bg-foreground/85" aria-hidden="true" />
            <span>Focus / 2+</span>
          </span>
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-7 gap-2 max-w-[268px]">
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
                "w-full aspect-square rounded-[6px] transition-colors duration-150",
                level === "future" &&
                  "border border-dashed border-border/55 bg-transparent",
                level === "none" &&
                  "bg-muted/75 border border-border/40",
                level === "low" &&
                  "bg-foreground/25 border border-foreground/10",
                level === "high" &&
                  "bg-foreground/85",
                cell.isToday &&
                  "ring-[1.5px] ring-foreground/85 ring-offset-2 ring-offset-background",
              )}
            />
          );
        })}
      </div>
    </section>
  );
}

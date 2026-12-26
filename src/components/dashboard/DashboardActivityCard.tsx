import { cn } from "@/lib/utils";
import type { MatrixDayCell } from "./activityData";

interface DashboardActivityCardProps {
  cells: MatrixDayCell[];
}

const WEEKDAY_HEADERS = ["M", "T", "W", "T", "F", "S", "S"] as const;

/**
 * 28-day matrix of closely arranged soft-cornered squares.
 * Partial days use a lighter emerald tint (no inner dot or border),
 * and today is marked with a crisp short bottom bar inside the square.
 */
export function DashboardActivityCard({ cells }: DashboardActivityCardProps) {
  return (
    <section aria-label="Last 28 days" className="min-w-0">
      <h2 className="text-[18px] font-semibold tracking-tight text-foreground leading-tight">
        28 days
      </h2>

      <div className="mt-4 grid grid-cols-7 gap-1.5">
        {WEEKDAY_HEADERS.map((label, idx) => (
          <span
            key={idx}
            className="text-[11px] font-mono font-medium text-muted-foreground text-center leading-none pb-1"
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
              aria-label={cell.isToday ? `${cell.label} (Today)` : cell.label}
              className={cn(
                "relative aspect-square w-full rounded-[8px] transition-colors duration-150",
                level === "future" && "border border-dashed border-muted-foreground/25 bg-transparent",
                level === "none" && "bg-muted/85",
                level === "low" && "bg-primary/35",
                level === "high" && "bg-primary",
                cell.isToday &&
                  "after:content-[''] after:absolute after:bottom-1.5 after:left-1/2 after:-translate-x-1/2 after:w-3.5 after:h-[2.5px] after:rounded-full",
                cell.isToday &&
                  (level === "high" ? "after:bg-primary-foreground" : "after:bg-foreground"),
              )}
            />
          );
        })}
      </div>

      <div className="mt-4 flex items-center gap-x-5 text-[12px] text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <span className="size-3 rounded-[3px] bg-muted/85" aria-hidden="true" />
          <span>None</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="size-3 rounded-[3px] bg-primary" aria-hidden="true" />
          <span>Done</span>
        </span>
      </div>
    </section>
  );
}

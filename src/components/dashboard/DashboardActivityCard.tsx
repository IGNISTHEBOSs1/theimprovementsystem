import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { triggerHaptic } from "@/lib/haptics";
import type { MatrixDayCell } from "./activityData";

interface DashboardActivityCardProps {
  cells: MatrixDayCell[];
}

const WEEKDAY_HEADERS = ["M", "T", "W", "T", "F", "S", "S"] as const;
const LEGEND_CLASSES = [
  "bg-muted border border-border/70",
  "bg-primary/25",
  "bg-primary/50",
  "bg-primary/75",
  "bg-primary",
] as const;

type IntensityLevel = "future" | 0 | 1 | 2 | 3 | 4;

function getCellIntensity(cell: MatrixDayCell): IntensityLevel {
  if (cell.isFuture) return "future";
  if (cell.count <= 0) return 0;
  if (cell.hasFocus) {
    if (cell.count >= 3) return 4;
    if (cell.count >= 2) return 3;
    return 2;
  }
  if (cell.count >= 3) return 3;
  if (cell.count >= 2) return 2;
  return 1;
}

/**
 * 28-day contribution heatmap matching a progressive multi-shade emerald scale:
 * fewer completed tasks render noticeably lighter green, today is crisp-outlined,
 * and tapping any square reveals that day's exact task count.
 */
export function DashboardActivityCard({ cells }: DashboardActivityCardProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const activeDaysCount = useMemo(
    () => cells.filter((c) => !c.isFuture && c.count > 0).length,
    [cells],
  );
  const selectedCell = useMemo(
    () => (selectedDate ? cells.find((c) => c.dateStr === selectedDate) ?? null : null),
    [cells, selectedDate],
  );
  const todayCell = useMemo(
    () => cells.find((c) => c.isToday) ?? null,
    [cells],
  );
  const readoutText = selectedCell
    ? selectedCell.label
    : todayCell
      ? `${activeDaysCount} of 28 active · Today: ${todayCell.count} ${todayCell.count === 1 ? "task" : "tasks"}`
      : `${activeDaysCount} active days`;

  return (
    <section aria-label="Last 28 days" className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[18px] font-semibold tracking-tight text-foreground leading-tight">
          28 days
        </h2>

        <div
          className="inline-flex items-center gap-1.5 text-[11px] font-mono text-muted-foreground tabular-nums shrink-0"
          aria-hidden="true"
        >
          <span>Less</span>
          <div className="flex items-center gap-1">
            {LEGEND_CLASSES.map((cls, idx) => (
              <span
                key={idx}
                className={cn("size-2.5 rounded-[2px]", cls)}
              />
            ))}
          </div>
          <span>More</span>
        </div>
      </div>

      <div className="mt-4 w-full">
        <div className="grid grid-cols-7 gap-1.5">
          {WEEKDAY_HEADERS.map((label, idx) => (
            <span
              key={idx}
              className="text-floor font-mono font-medium text-muted-foreground text-center leading-none pb-1"
              aria-hidden="true"
            >
              {label}
            </span>
          ))}

          {cells.map((cell) => {
            const level = getCellIntensity(cell);
            const isSelected = selectedDate === cell.dateStr;

            return (
              <button
                key={cell.dateStr}
                type="button"
                title={cell.label}
                aria-label={cell.isToday ? `${cell.label} (Today)` : cell.label}
                aria-pressed={isSelected}
                onClick={() => {
                  triggerHaptic("selection");
                  setSelectedDate((prev) => (prev === cell.dateStr ? null : cell.dateStr));
                }}
                className={cn(
                  "relative aspect-square w-full rounded-[4px] transition-[transform,opacity,background-color,box-shadow] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.94]",
                  // Invisible >= 44px touch target over compact visual square
                  "after:content-[''] after:absolute after:-inset-1",
                  level === "future" &&
                    "border border-dashed border-border/75 bg-transparent opacity-60",
                  level === 0 && "bg-muted border border-border/60",
                  level === 1 && "bg-primary/25",
                  level === 2 && "bg-primary/50",
                  level === 3 && "bg-primary/75",
                  level === 4 && "bg-primary",
                  cell.isToday &&
                    "ring-[1.75px] ring-foreground ring-offset-1 ring-offset-background z-[1]",
                  isSelected &&
                    !cell.isToday &&
                    "ring-[1.75px] ring-foreground/80 ring-offset-1 ring-offset-background z-[1]",
                )}
              />
            );
          })}
        </div>

        <p className="mt-3 text-[12px] font-mono text-muted-foreground tabular-nums truncate">
          {readoutText}
        </p>
      </div>
    </section>
  );
}

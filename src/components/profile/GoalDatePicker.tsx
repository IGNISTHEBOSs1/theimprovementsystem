import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { addDaysToDateKey } from "@/lib/trajectory";
import { triggerHaptic } from "@/lib/haptics";

interface GoalDatePickerProps {
  value: string; // YYYY-MM-DD
  todayStr: string; // YYYY-MM-DD
  onChange: (dateStr: string) => void;
  disabled?: boolean;
}

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"] as const;
const PRESETS = [
  { days: 30, label: "30d" },
  { days: 60, label: "60d" },
  { days: 90, label: "90d" },
  { days: 180, label: "6m" },
] as const;

function parseDateKey(key: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(key);
  if (match) {
    return {
      year: Number(match[1]),
      month: Number(match[2]) - 1,
      day: Number(match[3]),
    };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
}

function toDateKey(year: number, month: number, day: number): string {
  const mm = String(month + 1).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

/**
 * Kinetic-native flat calendar date picker matching Woodsmoke + Emerald tokens.
 * Uses soft-cornered square days and 44px touch targets with zero native browser popup.
 */
export function GoalDatePicker({
  value,
  todayStr,
  onChange,
  disabled = false,
}: GoalDatePickerProps) {
  const initial = parseDateKey(value || todayStr);
  const todayParts = parseDateKey(todayStr);

  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);

  const canGoPrev =
    viewYear > todayParts.year ||
    (viewYear === todayParts.year && viewMonth > todayParts.month);

  const monthTitle = useMemo(
    () =>
      new Date(Date.UTC(viewYear, viewMonth, 15)).toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }),
    [viewYear, viewMonth],
  );

  const calendarCells = useMemo(() => {
    const firstWeekday = (new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay() + 6) % 7; // Mon=0..Sun=6
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const cells: Array<{ key: string; day: number } | null> = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ key: toDateKey(viewYear, viewMonth, d), day: d });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const handleSelectPreset = (days: number) => {
    const next = addDaysToDateKey(todayStr, days);
    const parsed = parseDateKey(next);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
    onChange(next);
    triggerHaptic("selection");
  };

  const handlePrevMonth = () => {
    if (!canGoPrev) return;
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
    triggerHaptic("light");
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
    triggerHaptic("light");
  };

  return (
    <div className="space-y-3">
      {/* Quick preset buttons */}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map(({ days, label }) => {
          const presetKey = addDaysToDateKey(todayStr, days);
          const selected = value === presetKey;
          return (
            <button
              key={days}
              type="button"
              disabled={disabled}
              onClick={() => handleSelectPreset(days)}
              className={cn(
                "min-h-[44px] px-4 rounded-[12px] font-mono text-[13px] font-medium transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                selected
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-foreground border border-border hover:bg-accent",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Kinetic flat calendar card */}
      <div className="rounded-[16px] border border-border bg-background p-3 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={disabled || !canGoPrev}
            onClick={handlePrevMonth}
            aria-label="Previous month"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[12px] border border-border/70 bg-muted/40 text-foreground hover:bg-muted transition-colors disabled:opacity-30 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>

          <span className="text-[14px] font-semibold text-foreground tabular-nums">
            {monthTitle}
          </span>

          <button
            type="button"
            disabled={disabled}
            onClick={handleNextMonth}
            aria-label="Next month"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[12px] border border-border/70 bg-muted/40 text-foreground hover:bg-muted transition-colors disabled:opacity-30 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1" role="grid" aria-label={monthTitle}>
          {WEEKDAYS.map((label, idx) => (
            <span
              key={idx}
              className="text-center text-floor font-mono font-medium text-muted-foreground pb-1"
              aria-hidden="true"
            >
              {label}
            </span>
          ))}

          {calendarCells.map((cell, idx) => {
            if (!cell) {
              return <span key={`empty-${idx}`} aria-hidden="true" />;
            }
            const isPast = cell.key < todayStr;
            const isToday = cell.key === todayStr;
            const isSelected = cell.key === value;
            return (
              <button
                key={cell.key}
                type="button"
                disabled={disabled || isPast}
                onClick={() => {
                  onChange(cell.key);
                  triggerHaptic("selection");
                }}
                aria-label={cell.key}
                aria-pressed={isSelected}
                className={cn(
                  "relative min-h-[40px] aspect-square w-full flex items-center justify-center rounded-[8px] font-mono text-[13px] tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isSelected
                    ? "bg-primary text-primary-foreground font-semibold"
                    : isPast
                      ? "text-muted-foreground/35 cursor-not-allowed"
                      : "text-foreground hover:bg-muted",
                  isToday &&
                    !isSelected &&
                    "after:content-[''] after:absolute after:bottom-1 after:left-1/2 after:-translate-x-1/2 after:w-3 after:h-[2px] after:rounded-full after:bg-foreground",
                )}
              >
                {cell.day}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

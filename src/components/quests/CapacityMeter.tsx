import { Plus, Lock, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MAX_FOCUS_SLOTS, MAX_ROUTINE_SLOTS } from "@/hooks/useDashboardData";

interface CapacityMeterProps {
  activeFocusCount: number;
  activeRoutineCount: number;
  onAddPressed?: () => void;
  canAdd: boolean;
  className?: string;
}

export function CapacityMeter({
  activeFocusCount,
  activeRoutineCount,
  onAddPressed,
  canAdd,
  className,
}: CapacityMeterProps) {
  const isFocusLocked = activeFocusCount >= MAX_FOCUS_SLOTS;
  const routineRemaining = Math.max(0, MAX_ROUTINE_SLOTS - activeRoutineCount);
  const isAllFull = isFocusLocked && routineRemaining === 0;

  return (
    <section
      aria-label="Daily Capacity Status"
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border/50",
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-3 min-w-0">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-foreground">
          {isAllFull ? (
            <Lock className="size-3.5 text-warning shrink-0" aria-hidden="true" />
          ) : (
            <Target className="size-3.5 text-kinetic-ink shrink-0" aria-hidden="true" />
          )}
          <span className="tabular-nums">
            {activeFocusCount}/{MAX_FOCUS_SLOTS} Focus
          </span>
          <span className="text-muted-foreground/40" aria-hidden="true">/</span>
          <span className="tabular-nums text-muted-foreground">
            {activeRoutineCount}/{MAX_ROUTINE_SLOTS} Routines
          </span>
        </div>

        {/* Visual Capsule Capacity Dots (1 Focus + 5 Routines) */}
        <div className="flex items-center gap-1" aria-hidden="true">
          <span
            className={cn(
              "h-2 w-4 rounded-full transition-colors",
              isFocusLocked ? "bg-kinetic" : "bg-muted-foreground/25"
            )}
          />
          {Array.from({ length: MAX_ROUTINE_SLOTS }).map((_, index) => (
            <span
              key={index}
              className={cn(
                "size-2 rounded-full transition-colors",
                index < activeRoutineCount ? "bg-foreground/85" : "bg-muted-foreground/20"
              )}
            />
          ))}
        </div>
      </div>

      {canAdd && onAddPressed && (
        <Button
          type="button"
          onClick={onAddPressed}
          className="min-h-10 px-4 py-2 rounded-full bg-cobalt hover:bg-cobalt-hover text-white font-medium tracking-tight text-xs shadow-xs transition-[background-color,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cobalt/35 flex items-center gap-1.5 shrink-0 cursor-pointer"
          aria-label="Create task"
        >
          <Plus className="size-3.5 stroke-[2.2]" aria-hidden="true" />
          <span>New Task</span>
        </Button>
      )}
    </section>
  );
}

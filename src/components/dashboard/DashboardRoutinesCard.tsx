import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarClock, Check, Loader2, Pencil } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { type Quest } from "@/types/quest";
import { MAX_ROUTINE_SLOTS } from "@/hooks/useDashboardData";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";
import { TIS_SPRINGS } from "@/lib/motion-tokens";

interface DashboardRoutinesCardProps {
  activeRoutines: Quest[];
  completedRoutinesToday: Quest[];
  completing: boolean;
  onComplete: (questId: string) => void;
  onEdit: (quest: Quest) => void;
  onReschedule: (questId: string) => void;
}

interface RoutineRowProps {
  quest: Quest;
  completing: boolean;
  onComplete: (questId: string) => void;
  onEdit: (quest: Quest) => void;
  onReschedule: (questId: string) => void;
}

function ActiveRoutineRow({
  quest,
  completing,
  onComplete,
  onEdit,
  onReschedule,
}: RoutineRowProps) {
  const shouldReduceMotion = useReducedMotion();
  const [marking, setMarking] = useState(false);

  const handleMark = () => {
    if (completing || marking) return;
    triggerHaptic("success");
    soundEngine.playSuccess();
    setMarking(true);
    if (shouldReduceMotion) {
      onComplete(quest.id);
      return;
    }
    setTimeout(() => {
      onComplete(quest.id);
    }, 160);
  };

  return (
    <motion.li
      layout
      initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0 }}
      transition={{ layout: TIS_SPRINGS.settle, duration: 0.16 }}
      className={cn(
        "py-2.5 flex items-center justify-between gap-1 transition-colors duration-150",
        marking && "bg-primary/[0.06] rounded-[12px] px-2 -mx-2",
      )}
    >
      <div className="flex items-center gap-0.5 sm:gap-1 min-w-0 flex-1">
        <button
          type="button"
          onClick={handleMark}
          disabled={completing || marking}
          aria-label={`Mark routine "${quest.title}" as complete`}
          className="min-h-[44px] min-w-[44px] -my-2 -ml-2.5 flex items-center justify-center shrink-0 rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          <span
            className={cn(
              "size-6 rounded-full border-[1.5px] flex items-center justify-center transition-colors duration-150",
              marking
                ? "border-foreground bg-foreground text-background"
                : "border-muted-foreground/45 bg-transparent text-transparent hover:border-foreground/75",
            )}
          >
            {completing && !marking ? (
              <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden="true" />
            ) : (
              <Check className="size-3.5 stroke-[2.75]" aria-hidden="true" />
            )}
          </span>
        </button>

        <p
          className={cn(
            "min-w-0 flex-1 text-[14px] font-medium text-foreground leading-snug",
            marking && "text-muted-foreground",
          )}
        >
          {quest.title}
        </p>
      </div>

      <div className="flex items-center -space-x-2 shrink-0 -mr-3">
        <button
          type="button"
          onClick={() => {
            soundEngine.playTap();
            onReschedule(quest.id);
          }}
          disabled={completing || marking}
          aria-label={`Reschedule "${quest.title}" to tomorrow`}
          title="Move to tomorrow"
          className="size-11 flex items-center justify-center rounded-[12px] text-muted-foreground hover:text-foreground hover:bg-muted/60 active:scale-[0.98] transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CalendarClock className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => {
            soundEngine.playTap();
            onEdit(quest);
          }}
          disabled={completing || marking}
          aria-label={`Edit routine "${quest.title}"`}
          title="Edit routine"
          className="size-11 flex items-center justify-center rounded-[12px] text-muted-foreground hover:text-foreground hover:bg-muted/60 active:scale-[0.98] transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Pencil className="size-4" aria-hidden="true" />
        </button>
      </div>
    </motion.li>
  );
}

function CompletedRoutineRow({ quest }: { quest: Quest }) {
  const shouldReduceMotion = useReducedMotion();
  return (
    <motion.li
      layout
      initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ layout: TIS_SPRINGS.settle, duration: shouldReduceMotion ? 0 : 0.16 }}
      className="py-2.5 flex items-center gap-0.5 sm:gap-1 min-w-0"
    >
      <span className="min-h-[44px] min-w-[44px] -my-2 -ml-2.5 flex items-center justify-center shrink-0">
        <span className="size-6 rounded-full bg-foreground/15 text-foreground flex items-center justify-center">
          <Check className="size-3.5 stroke-[2.75]" aria-hidden="true" />
        </span>
      </span>
      <p className="text-[14px] font-medium text-muted-foreground leading-snug min-w-0">
        {quest.title}
      </p>
    </motion.li>
  );
}

/**
 * Open-canvas Routines section — zero outer card border, zero nested pill boxes.
 * Connects directly to the rest of the workspace via subtle hairline rows.
 */
export function DashboardRoutinesCard({
  activeRoutines,
  completedRoutinesToday,
  completing,
  onComplete,
  onEdit,
  onReschedule,
}: DashboardRoutinesCardProps) {
  const doneCount = completedRoutinesToday.length;
  const totalCount = activeRoutines.length + doneCount;
  const progressRatio = totalCount > 0 ? Math.min(1, doneCount / totalCount) : 0;
  const openSlots = Math.max(0, MAX_ROUTINE_SLOTS - activeRoutines.length);

  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progressRatio);

  return (
    <section aria-labelledby="dashboard-routines-heading" className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h2
          id="dashboard-routines-heading"
          className="text-[18px] font-semibold tracking-tight text-foreground leading-tight"
        >
          Routines
        </h2>

        <div className="flex items-center gap-3 shrink-0">
          {totalCount > 0 && (
            <div
              className="relative size-10 flex items-center justify-center shrink-0"
              role="img"
              aria-label={`${doneCount} of ${totalCount} routines done today`}
            >
              <svg className="size-10 -rotate-90" viewBox="0 0 40 40" aria-hidden="true">
                <circle
                  cx="20"
                  cy="20"
                  r={radius}
                  fill="none"
                  stroke="hsl(var(--muted))"
                  strokeWidth="3"
                />
                <circle
                  cx="20"
                  cy="20"
                  r={radius}
                  fill="none"
                  stroke="hsl(var(--foreground))"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  style={{ transition: "stroke-dashoffset 280ms cubic-bezier(0.16, 1, 0.3, 1)" }}
                />
              </svg>
              <span className="absolute font-mono text-[11px] font-semibold text-foreground tabular-nums leading-none">
                {doneCount}/{totalCount}
              </span>
            </div>
          )}

          <Link
            to="/quests"
            className="inline-flex items-center justify-center min-h-[44px] px-3.5 rounded-[12px] bg-secondary hover:bg-secondary/80 text-[13px] font-medium text-foreground transition-colors active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Manage
          </Link>
        </div>
      </div>

      {totalCount > 0 ? (
        <ul className="mt-3 divide-y divide-border/50 border-y border-border/50">
          <AnimatePresence mode="popLayout" initial={false}>
            {activeRoutines.map((routine) => (
              <ActiveRoutineRow
                key={routine.id}
                quest={routine}
                completing={completing}
                onComplete={onComplete}
                onEdit={onEdit}
                onReschedule={onReschedule}
              />
            ))}
            {completedRoutinesToday.map((routine) => (
              <CompletedRoutineRow key={routine.id} quest={routine} />
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <div className="mt-3 border-y border-border/50 py-4 flex items-center justify-between gap-3">
          <p className="text-[14px] text-muted-foreground">No routines today.</p>
          <Link
            to="/quests"
            className="inline-flex items-center min-h-[44px] px-4 rounded-[12px] bg-secondary hover:bg-secondary/80 text-[13px] font-medium text-foreground shrink-0 active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Add
          </Link>
        </div>
      )}

      {totalCount > 0 && (
        <div className="mt-2.5 flex items-center justify-between gap-2 min-h-[44px]">
          <div
            className="flex items-center gap-1.5"
            role="img"
            aria-label={`${doneCount} of ${totalCount} scheduled routines completed today`}
          >
            {Array.from({ length: MAX_ROUTINE_SLOTS }, (_, idx) => {
              const isDoneSlot = idx < doneCount;
              const isPendingSlot = !isDoneSlot && idx < totalCount;
              return (
                <span
                  key={idx}
                  className={cn(
                    "h-1.5 w-5 rounded-full transition-colors duration-200",
                    isDoneSlot
                      ? "bg-foreground"
                      : isPendingSlot
                        ? "bg-foreground/20"
                        : "bg-muted",
                  )}
                />
              );
            })}
          </div>
          {openSlots > 0 && (
            <Link
              to="/quests"
              className="inline-flex items-center min-h-[44px] px-3 -mr-3 rounded-[12px] text-[13px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 active:scale-[0.98] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Add routine
            </Link>
          )}
        </div>
      )}
    </section>
  );
}

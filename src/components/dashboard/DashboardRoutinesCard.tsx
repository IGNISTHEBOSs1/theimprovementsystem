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
        "rounded-[12px] hover:bg-muted/60 pl-1.5 pr-1 py-1.5 flex items-center justify-between gap-1 transition-colors duration-150",
        marking && "bg-primary/10",
      )}
    >
      <div className="flex items-center gap-1 min-w-0 flex-1">
        <button
          type="button"
          onClick={handleMark}
          disabled={completing || marking}
          aria-label={`Mark routine "${quest.title}" as complete`}
          className="min-h-[44px] min-w-[44px] -my-1 -ml-1.5 flex items-center justify-center shrink-0 rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          <span
            className={cn(
              "size-6 rounded-full border-[1.5px] flex items-center justify-center transition-colors duration-150",
              marking
                ? "border-primary bg-primary text-primary-foreground"
                : "border-muted-foreground/60 bg-transparent text-transparent hover:border-foreground",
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
            "min-w-0 flex-1 text-[15px] font-medium text-foreground leading-snug py-1",
            marking && "text-muted-foreground",
          )}
        >
          {quest.title}
        </p>
      </div>

      <div className="flex items-center -space-x-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            soundEngine.playTap();
            onReschedule(quest.id);
          }}
          disabled={completing || marking}
          aria-label={`Reschedule "${quest.title}" to tomorrow`}
          title="Move to tomorrow"
          className="size-11 flex items-center justify-center rounded-[12px] text-muted-foreground hover:text-foreground hover:bg-muted active:scale-[0.98] transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
          className="size-11 flex items-center justify-center rounded-[12px] text-muted-foreground hover:text-foreground hover:bg-muted active:scale-[0.98] transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
      className="pl-1.5 pr-3 py-1.5 flex items-center gap-1 min-w-0"
    >
      <span className="min-h-[44px] min-w-[44px] -my-1 -ml-1.5 flex items-center justify-center shrink-0">
        <span className="size-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
          <Check className="size-3.5 stroke-[2.75]" aria-hidden="true" />
        </span>
      </span>
      <p className="text-[15px] font-medium text-muted-foreground leading-snug min-w-0 py-1">
        {quest.title}
      </p>
    </motion.li>
  );
}

/**
 * Open, borderless Routines list using plain "2 of 4" count (no bars, no card box).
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
  const openSlots = Math.max(0, MAX_ROUTINE_SLOTS - activeRoutines.length);

  return (
    <section
      aria-labelledby="dashboard-routines-heading"
      className="px-1 min-w-0"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2
            id="dashboard-routines-heading"
            className="text-[18px] font-semibold tracking-tight text-foreground leading-tight"
          >
            Routines
          </h2>
          {totalCount > 0 && (
            <span className="font-mono text-[13px] text-muted-foreground tabular-nums whitespace-nowrap">
              {doneCount} of {totalCount}
            </span>
          )}
        </div>

        <Link
          to="/quests"
          className="inline-flex items-center justify-center min-h-[44px] px-3.5 rounded-[12px] text-[14px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Manage
        </Link>
      </div>

      {totalCount > 0 ? (
        <ul className="mt-2 divide-y divide-border">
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
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-[15px] text-muted-foreground">No routines today.</p>
          <Link
            to="/quests"
            className="inline-flex items-center min-h-[44px] px-4 rounded-[12px] bg-primary hover:bg-primary-hover text-[14px] font-semibold text-primary-foreground shrink-0 active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Add
          </Link>
        </div>
      )}

      {totalCount > 0 && openSlots > 0 && (
        <div className="mt-2 flex items-center justify-end">
          <Link
            to="/quests"
            className="inline-flex items-center min-h-[44px] px-3.5 rounded-[12px] text-[14px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted active:scale-[0.98] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Add routine
          </Link>
        </div>
      )}
    </section>
  );
}

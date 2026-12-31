import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarClock, Check, ChevronRight, Loader2, Pencil, Plus } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AnimatedCheckmark } from "@/components/ui/wait-checklist";
import { cn } from "@/lib/utils";
import { type Quest } from "@/types/quest";
import { MAX_ROUTINE_SLOTS } from "@/hooks/useDashboardData";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";
import { TIS_SPRINGS } from "@/lib/motion-tokens";

interface DashboardRoutinesCardProps {
  activeRoutines: Quest[];
  completedRoutinesToday: Quest[];
  deferredCount?: number;
  starterRoutines?: string[];
  completing: boolean;
  onComplete: (questId: string) => void;
  onEdit: (quest: Quest) => void;
  onReschedule: (questId: string) => void;
  onQuickAddRoutine?: (title: string) => void;
}

interface RoutineRowProps {
  quest: Quest;
  completing: boolean;
  onComplete: (questId: string) => void;
  onEdit: (quest: Quest) => void;
  onReschedule: (questId: string) => void;
  isFirst: boolean;
  isLast: boolean;
}

function ActiveRoutineRow({
  quest,
  completing,
  onComplete,
  onEdit,
  onReschedule,
  isFirst,
  isLast,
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
        "relative flex items-center justify-between gap-2 py-2 transition-colors duration-150",
        marking && "opacity-75",
      )}
    >
      {/* Vertical connected thread spine behind circular nodes */}
      {!isFirst && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-[22px] top-0 h-1/2 w-px bg-border"
        />
      )}
      {!isLast && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-[22px] top-1/2 bottom-0 w-px bg-border"
        />
      )}

      <div className="flex items-center gap-1 min-w-0 flex-1">
        <button
          type="button"
          onClick={handleMark}
          disabled={completing || marking}
          aria-label={`Mark routine "${quest.title}" as complete`}
          className="relative z-10 size-11 flex items-center justify-center shrink-0 rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          <span
            className={cn(
              "size-6 rounded-full border-[1.5px] flex items-center justify-center transition-colors duration-150",
              marking
                ? "border-primary bg-primary text-primary-foreground"
                : "border-muted-foreground/70 bg-background text-transparent hover:border-foreground",
            )}
          >
            {completing && !marking ? (
              <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden="true" />
            ) : marking ? (
              <AnimatedCheckmark className="size-3.5" strokeWidth={2.75} />
            ) : (
              <Check className="size-3.5 stroke-[2.75]" aria-hidden="true" />
            )}
          </span>
        </button>

        <p
          className={cn(
            "min-w-0 flex-1 text-list-title font-medium text-foreground break-words transition-all duration-150",
            marking && "line-through text-muted-foreground opacity-60",
          )}
        >
          {quest.title}
        </p>
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            soundEngine.playTap();
            onReschedule(quest.id);
          }}
          disabled={completing || marking}
          aria-label={`Reschedule "${quest.title}" to tomorrow`}
          title="Move to tomorrow"
          className="size-11 flex items-center justify-center rounded-[12px] text-muted-foreground hover:text-foreground active:scale-[0.97] transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group/btn"
        >
          <span className="size-9 rounded-[10px] border border-border/70 bg-muted/40 group-hover/btn:bg-muted group-hover/btn:border-border flex items-center justify-center transition-colors">
            <CalendarClock className="size-4" aria-hidden="true" />
          </span>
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
          className="size-11 flex items-center justify-center rounded-[12px] text-muted-foreground hover:text-foreground active:scale-[0.97] transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group/btn"
        >
          <span className="size-9 rounded-[10px] border border-border/70 bg-muted/40 group-hover/btn:bg-muted group-hover/btn:border-border flex items-center justify-center transition-colors">
            <Pencil className="size-4" aria-hidden="true" />
          </span>
        </button>
      </div>
    </motion.li>
  );
}

function CompletedRoutineRow({
  quest,
  isFirst,
  isLast,
}: {
  quest: Quest;
  isFirst: boolean;
  isLast: boolean;
}) {
  const shouldReduceMotion = useReducedMotion();
  return (
    <motion.li
      layout
      initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ layout: TIS_SPRINGS.settle, duration: shouldReduceMotion ? 0 : 0.16 }}
      className="relative py-2 flex items-center gap-1 min-w-0"
    >
      {!isFirst && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-[22px] top-0 h-1/2 w-px bg-border"
        />
      )}
      {!isLast && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-[22px] top-1/2 bottom-0 w-px bg-border"
        />
      )}

      <span className="relative z-10 size-11 flex items-center justify-center shrink-0">
        <span className="size-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
          <Check className="size-3.5 stroke-[2.75]" aria-hidden="true" />
        </span>
      </span>
      <p className="text-list-title font-medium text-muted-foreground/75 line-through min-w-0 break-words">
        {quest.title}
      </p>
    </motion.li>
  );
}

/**
 * Connected circular-node routine path with a compact radial completion ring
 * and stadium-pill Manage control.
 */
export function DashboardRoutinesCard({
  activeRoutines,
  completedRoutinesToday,
  deferredCount = 0,
  starterRoutines = [],
  completing,
  onComplete,
  onEdit,
  onReschedule,
  onQuickAddRoutine,
}: DashboardRoutinesCardProps) {
  const [addingStarter, setAddingStarter] = useState<string | null>(null);
  const doneCount = completedRoutinesToday.length;
  const totalCount = activeRoutines.length + doneCount;
  const openSlots = Math.max(0, MAX_ROUTINE_SLOTS - activeRoutines.length);
  const ratio = totalCount > 0 ? doneCount / totalCount : 0;
  const allDone = totalCount > 0 && doneCount === totalCount;
  const shouldReduceMotion = useReducedMotion();

  const ringRadius = 11;
  const circumference = 2 * Math.PI * ringRadius;
  const dashOffset = circumference * (1 - ratio);
  const showAddNode = totalCount > 0 && openSlots > 0;

  return (
    <section
      aria-labelledby="dashboard-routines-heading"
      data-tour="routines-section"
      className="min-w-0 rounded-[20px]"
    >
      <div className="flex items-center justify-between gap-4">
        <h2
          id="dashboard-routines-heading"
          className="text-[18px] font-semibold tracking-tight text-foreground leading-tight"
        >
          Routines
        </h2>

        <div className="flex items-center gap-3 shrink-0">
          {totalCount > 0 && (
            <div className="inline-flex items-center gap-2">
              <div className="relative size-6 shrink-0 flex items-center justify-center">
                <svg
                  viewBox="0 0 28 28"
                  className="size-6 shrink-0 -rotate-90"
                  aria-hidden="true"
                >
                  <circle
                    cx="14"
                    cy="14"
                    r={ringRadius}
                    fill={allDone ? "hsl(var(--primary))" : "none"}
                    stroke="hsl(var(--muted))"
                    strokeWidth={allDone ? "0" : "3"}
                    className={shouldReduceMotion ? "" : "transition-[fill,stroke-width] duration-300 ease-out"}
                  />
                  <circle
                    cx="14"
                    cy="14"
                    r={ringRadius}
                    fill="none"
                    stroke="hsl(var(--primary))"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    className={shouldReduceMotion ? "" : "transition-[stroke-dashoffset] duration-300 ease-out"}
                  />
                </svg>
                <AnimatePresence>
                  {allDone && (
                    <motion.span
                      key="routines-all-done-check"
                      initial={shouldReduceMotion ? false : { scale: 0.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={shouldReduceMotion ? { opacity: 0 } : { scale: 0.4, opacity: 0 }}
                      transition={shouldReduceMotion ? { duration: 0 } : TIS_SPRINGS.settle}
                      className="pointer-events-none absolute inset-0 flex items-center justify-center text-primary-foreground"
                      aria-hidden="true"
                    >
                      <Check className="size-3.5 stroke-[3]" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
              <span
                className={cn(
                  "font-mono text-tertiary tabular-nums whitespace-nowrap transition-colors duration-200",
                  allDone ? "text-foreground font-medium" : "text-muted-foreground",
                )}
              >
                {doneCount}/{totalCount}
              </span>
            </div>
          )}

          <Link
            to="/quests"
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-[12px] border border-border bg-card text-btn-sm font-medium text-foreground hover:bg-muted transition-colors active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>Manage</span>
            <ArrowRight className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {totalCount > 0 ? (
        <div className="mt-3">
          <ul>
            <AnimatePresence mode="popLayout" initial={false}>
              {activeRoutines.map((routine, idx) => (
                <ActiveRoutineRow
                  key={routine.id}
                  quest={routine}
                  completing={completing}
                  onComplete={onComplete}
                  onEdit={onEdit}
                  onReschedule={onReschedule}
                  isFirst={idx === 0}
                  isLast={!showAddNode && idx === activeRoutines.length - 1 && completedRoutinesToday.length === 0}
                />
              ))}
              {completedRoutinesToday.map((routine, idx) => (
                <CompletedRoutineRow
                  key={routine.id}
                  quest={routine}
                  isFirst={activeRoutines.length === 0 && idx === 0}
                  isLast={!showAddNode && idx === completedRoutinesToday.length - 1}
                />
              ))}
            </AnimatePresence>
          </ul>

          {showAddNode && (
            <Link
              to="/quests"
              className="relative py-2 pr-2 min-h-[44px] w-full flex items-center gap-1 text-btn-sm font-medium text-muted-foreground hover:text-foreground active:scale-[0.98] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-[12px] group"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-[22px] top-0 h-1/2 w-px bg-border"
              />
              <span className="relative z-10 size-11 flex items-center justify-center shrink-0">
                <span className="size-6 rounded-full border border-dashed border-muted-foreground/60 bg-background flex items-center justify-center group-hover:border-foreground transition-colors">
                  <Plus className="size-3.5" aria-hidden="true" />
                </span>
              </span>
              <span>Add routine</span>
              <ChevronRight className="size-4 ml-auto text-muted-foreground group-hover:text-foreground transition-colors" aria-hidden="true" />
            </Link>
          )}
        </div>
      ) : deferredCount > 0 ? (
        <div className="mt-4 flex items-center justify-between gap-4">
          <p className="text-primary-body text-muted-foreground">
            {deferredCount} moved to later.
          </p>
          <Link
            to="/quests#rescheduled"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-[12px] bg-primary hover:bg-primary-hover text-btn-sm font-semibold text-primary-foreground shrink-0 active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>View</span>
            <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {starterRoutines.length > 0 && onQuickAddRoutine ? (
            <>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Starter routines">
                {starterRoutines.slice(0, 3).map((title) => {
                  const isAdding = addingStarter === title;
                  return (
                    <button
                      key={title}
                      type="button"
                      disabled={completing || Boolean(addingStarter)}
                      onClick={() => {
                        soundEngine.playTap();
                        triggerHaptic("selection");
                        setAddingStarter(title);
                        Promise.resolve(onQuickAddRoutine(title)).finally(() => setAddingStarter(null));
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-[12px] border border-border bg-card text-btn-sm font-medium text-foreground hover:bg-muted active:scale-[0.97] transition-[transform,color,background-color,border-color] duration-150 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {isAdding ? (
                        <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden="true" />
                      ) : (
                        <Plus className="size-3.5 text-kinetic-ink" aria-hidden="true" />
                      )}
                      <span>{title}</span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-4">
              <p className="text-primary-body text-muted-foreground">No routines today.</p>
              <Link
                to="/quests"
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-[12px] bg-primary hover:bg-primary-hover text-btn-sm font-semibold text-primary-foreground shrink-0 active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Add</span>
              </Link>
            </div>
          )}
        </div>
      )}
      {totalCount > 0 && deferredCount > 0 && (
        <div className="mt-3">
          <Link
            to="/quests#rescheduled"
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-[12px] border border-border bg-card text-[13px] font-medium text-foreground hover:bg-muted active:scale-[0.98] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CalendarClock className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
            <span>{deferredCount} moved to later</span>
            <ArrowRight className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
          </Link>
        </div>
      )}
    </section>
  );
}

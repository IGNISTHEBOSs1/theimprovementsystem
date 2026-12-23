import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarClock, Check, Loader2, Pencil, Plus, Target } from "lucide-react";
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

interface RoutinePillRowProps {
  quest: Quest;
  completing: boolean;
  onComplete: (questId: string) => void;
  onEdit: (quest: Quest) => void;
  onReschedule: (questId: string) => void;
}

function ActiveRoutinePill({
  quest,
  completing,
  onComplete,
  onEdit,
  onReschedule,
}: RoutinePillRowProps) {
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
      initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
      transition={{ layout: TIS_SPRINGS.settle, duration: 0.16 }}
      className={cn(
        "rounded-[14px] border border-border/80 bg-muted/40 hover:bg-muted/65 px-3 py-2.5 flex items-center justify-between gap-2 transition-colors duration-150",
        marking && "border-primary/45 bg-primary/10",
      )}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <button
          type="button"
          onClick={handleMark}
          disabled={completing || marking}
          aria-label={`Mark routine "${quest.title}" as complete`}
          className="min-h-[44px] min-w-[44px] -my-2 -ml-1.5 flex items-center justify-center shrink-0 rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          <span
            className={cn(
              "size-6 rounded-full border-[1.5px] flex items-center justify-center transition-colors duration-150",
              marking
                ? "border-primary bg-primary text-primary-foreground"
                : "border-muted-foreground/50 bg-transparent text-transparent hover:border-primary",
            )}
          >
            {completing && !marking ? (
              <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden="true" />
            ) : (
              <Check className="size-3.5 stroke-[2.75]" aria-hidden="true" />
            )}
          </span>
        </button>

        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "text-[14px] font-medium text-foreground leading-snug break-words",
              marking && "text-muted-foreground",
            )}
          >
            {quest.title}
          </p>
          {quest.linkedToGoal && quest.goalName && (
            <span className="mt-0.5 inline-flex items-center gap-1 text-[12px] text-muted-foreground truncate max-w-full">
              <Target className="size-2.5 text-kinetic-ink shrink-0" aria-hidden="true" />
              <span className="truncate">{quest.goalName}</span>
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center shrink-0 -mr-1">
        <button
          type="button"
          onClick={() => {
            soundEngine.playTap();
            onReschedule(quest.id);
          }}
          disabled={completing || marking}
          aria-label={`Reschedule "${quest.title}" to tomorrow`}
          title="Move to tomorrow"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[12px] text-muted-foreground hover:text-foreground hover:bg-background/50 active:scale-[0.97] transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[12px] text-muted-foreground hover:text-foreground hover:bg-background/50 active:scale-[0.97] transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Pencil className="size-4" aria-hidden="true" />
        </button>
      </div>
    </motion.li>
  );
}

function CompletedRoutinePill({ quest }: { quest: Quest }) {
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ layout: TIS_SPRINGS.settle, duration: 0.16 }}
      className="rounded-[14px] border border-primary/30 bg-primary/[0.06] px-3 py-2.5 flex items-center justify-between gap-2"
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <span className="min-h-[44px] min-w-[44px] -my-2 -ml-1.5 flex items-center justify-center shrink-0">
          <span className="size-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
            <Check className="size-3.5 stroke-[3]" aria-hidden="true" />
          </span>
        </span>
        <p className="text-[14px] font-medium text-muted-foreground leading-snug break-words min-w-0">
          {quest.title}
        </p>
      </div>
      <span className="text-[12px] font-mono font-medium text-kinetic-ink pr-2 shrink-0">
        Done
      </span>
    </motion.li>
  );
}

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

  // Crisp 40x40 completion ring (Tasks widget style)
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progressRatio);

  return (
    <section
      aria-labelledby="dashboard-routines-heading"
      className="rounded-[20px] border border-border bg-card shadow-card p-5 sm:p-6"
    >
      {/* Header row with title + circular completion ring */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="dashboard-routines-heading"
            className="text-[18px] font-semibold tracking-tight text-foreground leading-tight"
          >
            Routines
          </h2>
          <p className="text-[12px] font-mono text-muted-foreground mt-0.5 tabular-nums">
            {totalCount === 0
              ? `0 of ${MAX_ROUTINE_SLOTS} slots used`
              : `${activeRoutines.length} active · ${MAX_ROUTINE_SLOTS} max`}
          </p>
        </div>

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
                  stroke="hsl(var(--primary))"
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
            className="inline-flex items-center justify-center gap-1 min-h-[36px] px-3 rounded-[12px] bg-secondary hover:bg-secondary/80 text-[13px] font-medium text-foreground transition-colors active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>Manage</span>
          </Link>
        </div>
      </div>

      {/* Capsule list */}
      {totalCount > 0 ? (
        <ul className="mt-4 space-y-2">
          <AnimatePresence mode="popLayout" initial={false}>
            {activeRoutines.map((routine) => (
              <ActiveRoutinePill
                key={routine.id}
                quest={routine}
                completing={completing}
                onComplete={onComplete}
                onEdit={onEdit}
                onReschedule={onReschedule}
              />
            ))}
            {completedRoutinesToday.map((routine) => (
              <CompletedRoutinePill key={routine.id} quest={routine} />
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <div className="mt-4 rounded-[14px] border border-dashed border-border/80 px-4 py-5 flex items-center justify-between gap-3">
          <p className="text-[14px] text-muted-foreground">No routines scheduled today</p>
          <Link
            to="/quests"
            className="inline-flex items-center gap-1 min-h-[40px] px-3.5 rounded-[12px] bg-secondary hover:bg-secondary/80 text-[13px] font-medium text-foreground shrink-0 active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>Add</span>
          </Link>
        </div>
      )}

      {/* Quiet slot capacity dots footer when open slots remain */}
      {totalCount > 0 && openSlots > 0 && (
        <div className="mt-4 pt-3 border-t border-border/50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {Array.from({ length: MAX_ROUTINE_SLOTS }, (_, idx) => (
              <span
                key={idx}
                className={cn(
                  "h-1.5 w-4 rounded-full transition-colors",
                  idx < activeRoutines.length ? "bg-primary" : "bg-muted",
                )}
              />
            ))}
          </div>
          <Link
            to="/quests"
            className="text-[12px] font-medium text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {openSlots} {openSlots === 1 ? "slot" : "slots"} open
          </Link>
        </div>
      )}
    </section>
  );
}

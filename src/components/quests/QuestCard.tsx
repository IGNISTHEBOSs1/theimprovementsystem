import { useState, useRef, useEffect } from "react";
import { CalendarClock, Check, Target, Loader2, Lock, Pencil, Repeat, Zap, X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Quest, getQuestRole } from "@/types/quest";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";
import { TIS_EASINGS } from "@/lib/motion-tokens";
import { cn } from "@/lib/utils";

interface QuestCardProps {
  quest: Quest;
  completing?: boolean;
  onComplete: (questId: string) => void;
  onEdit?: (quest: Quest) => void;
  onReschedule?: (questId: string) => void;
  onCancel?: (questId: string) => void;
  cancelling?: boolean;
  onPauseSeries?: (seriesId: string) => void;
  grouped?: boolean;
}

export function QuestCard({ quest, completing, onComplete, onEdit, onReschedule, onCancel, cancelling, grouped = false }: QuestCardProps) {
  const [completionStage, setCompletionStage] = useState<"idle" | "shrink">("idle");
  const completeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const isDone = quest.completed || quest.failed;
  const isCompleted = quest.completed || completionStage !== "idle";
  const isFocus = getQuestRole(quest) === "focus";
  const canEdit = Boolean(onEdit) && !isDone && completionStage === "idle";
  const canReschedule = Boolean(onReschedule) && !isFocus && !isDone && completionStage === "idle";
  const canCancel = Boolean(onCancel) && !isDone && !quest.seriesId && completionStage === "idle";

  useEffect(() => {
    return () => {
      if (completeTimerRef.current) {
        clearTimeout(completeTimerRef.current);
        completeTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!completing && !quest.completed && completionStage !== "idle" && !completeTimerRef.current) {
      setCompletionStage("idle");
    }
  }, [completing, quest.completed, completionStage]);

  const handleMarkComplete = () => {
    if (completing || isDone) return;
    if (completionStage !== "idle") {
      if (completeTimerRef.current) {
        clearTimeout(completeTimerRef.current);
        completeTimerRef.current = null;
      }
      setCompletionStage("idle");
      return;
    }

    setCompletionStage("shrink");
    triggerHaptic("success");
    soundEngine.playSuccess();
    if (shouldReduceMotion) {
      onComplete(quest.id);
    } else {
      completeTimerRef.current = setTimeout(() => {
        completeTimerRef.current = null;
        onComplete(quest.id);
      }, 200);
    }
  };

  return (
    <motion.li
      layout
      initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
      animate={
        shouldReduceMotion
          ? { opacity: isDone ? 0.65 : 1 }
          : completionStage === "shrink"
          ? {
              scale: 0.93,
              x: 0,
              opacity: 1,
              y: 2,
              boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.22), 0 8px 10px -6px rgba(0, 0, 0, 0.18)",
            }
          : {
              scale: 1,
              x: 0,
              opacity: isDone ? 0.65 : 1,
              y: 0,
              boxShadow: "0 1px 3px 0 rgba(0, 0, 0, 0.05)",
            }
      }
      exit={
        shouldReduceMotion
          ? { opacity: 0 }
          : { scale: 0.96, x: 24, y: -4, opacity: 0, transition: { duration: 0.20, ease: TIS_EASINGS.exitDecel } }
      }
      transition={{
        duration: completionStage === "shrink" ? 0.22 : 0.26,
        ease: TIS_EASINGS.exitDecel,
        layout: { type: "spring", stiffness: 360, damping: 28 },
      }}
      className={cn(
        "group relative flex flex-col justify-between gap-2.5 transition-colors duration-150 sm:flex-row sm:items-center sm:gap-4 overflow-hidden",
        grouped
          ? "px-1 sm:px-2 py-3.5"
          : "rounded-2xl border border-border/70 bg-card/70 milled-slab p-4 sm:px-5 sm:py-4 shadow-xs",
        completionStage !== "idle"
          ? "bg-kinetic/10 border-kinetic/40"
          : isDone
          ? "bg-muted/20 opacity-65"
          : !grouped && "hover:bg-card/90 hover:border-border"
      )}
    >
      {/* LEFT AXIS: Tactile check-target & task title */}
      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
        {/* Tactile Check Target with 44x44px touch envelope */}
        <div className="relative flex items-center justify-center shrink-0">
          <button
            type="button"
            onClick={handleMarkComplete}
            disabled={completing || isDone || quest.completed}
            aria-label={
              isCompleted
                ? `Task "${quest.title}" completed`
                : `Mark "${quest.title}" as complete`
            }
            className={cn(
              "relative size-6 shrink-0 rounded-full border-[1.5px] transition-colors duration-150 flex items-center justify-center focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cobalt/35 active:scale-[0.97] cursor-pointer before:absolute before:-inset-2.5 before:content-['']",
              isCompleted
                ? "border-kinetic bg-kinetic text-white scale-105"
                : quest.failed
                ? "border-muted-foreground/30 bg-muted/40 text-muted-foreground cursor-not-allowed"
                : "border-muted-foreground/45 bg-transparent text-transparent hover:border-kinetic hover:text-kinetic-ink/50"
            )}
          >
            {completing && !isCompleted ? (
              <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden="true" />
            ) : isCompleted ? (
              <Check className="size-3.5 stroke-[3] animate-in zoom-in-75 duration-200" aria-hidden="true" />
            ) : (
              <Check className="size-3.5 stroke-[2]" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Manufactured Text Edge */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3
              className={cn(
                "text-sm sm:text-base font-semibold tracking-tight text-foreground transition-colors line-clamp-2 break-words leading-snug",
                isCompleted && "line-through text-muted-foreground font-normal",
                quest.failed && "text-muted-foreground line-through"
              )}
            >
              {quest.title}
            </h3>
          </div>

          {/* Metadata line */}
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
            {quest.linkedToGoal && quest.goalName && (
              <span className="inline-flex items-center gap-1 font-medium text-foreground/85 max-w-[160px] truncate">
                <Target className="size-3 text-primary shrink-0" aria-hidden="true" />
                <span className="truncate">{quest.goalName}</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-xs">
              {quest.seriesId ? <Repeat className="size-3 text-primary/70" /> : <Zap className="size-3 text-muted-foreground" />}
              <span>{quest.seriesId ? "Daily routine" : "Today"}</span>
            </span>
            {isFocus && !isDone && (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-muted-foreground">
                <Lock className="size-3" aria-hidden="true" />
                <span>Locked today</span>
              </span>
            )}
          </div>
        </div>

        {/* Mobile 44x44px Reschedule, Edit & Cancel Actions */}
        {(canReschedule || canEdit || canCancel) && (
          <div className="sm:hidden flex items-center shrink-0 self-center -mr-1">
            {canReschedule && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  onReschedule!(quest.id);
                }}
                disabled={cancelling || completing}
                className="size-11 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-muted-foreground/70 hover:text-foreground hover:bg-muted/60 active:scale-[0.97] transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cobalt/35"
                title="Reschedule to tomorrow"
                aria-label={`Reschedule "${quest.title}" to tomorrow`}
              >
                <CalendarClock className="size-4" aria-hidden="true" />
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  onEdit!(quest);
                }}
                disabled={cancelling || completing}
                className="size-11 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-muted-foreground/70 hover:text-foreground hover:bg-muted/60 active:scale-[0.97] transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cobalt/35"
                title="Edit task"
                aria-label={`Edit task "${quest.title}"`}
              >
                <Pencil className="size-4" aria-hidden="true" />
              </button>
            )}
            {canCancel && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  onCancel!(quest.id);
                }}
                disabled={cancelling || completing}
                className="size-11 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 active:scale-[0.97] transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-destructive/35"
                title="Delete task"
                aria-label={`Delete task "${quest.title}"`}
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* RIGHT AXIS (Tablet/Desktop): Streamlined metadata & actions */}
      <div className="hidden sm:flex items-center gap-3 shrink-0 text-xs">
        {/* Goal Indicator */}
        {quest.linkedToGoal && quest.goalName && (
          <div
            className="flex items-center gap-1.5 text-muted-foreground max-w-[180px] truncate"
            title={`Goal: ${quest.goalName}`}
          >
            <Target className="size-3 text-primary shrink-0" aria-hidden="true" />
            <span className="truncate font-medium">{quest.goalName}</span>
          </div>
        )}

        {/* Cadence Tag */}
        <span className="text-muted-foreground font-sans text-xs">
          {quest.seriesId ? "Daily" : "Today"}
        </span>

        {/* Status or Secondary Actions */}
        {isCompleted ? (
          <div className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400 text-xs pl-1">
            <Check className="size-3.5 stroke-[2.5]" aria-hidden="true" />
            <span>Done</span>
          </div>
        ) : quest.failed ? (
          <span className="text-muted-foreground text-xs font-mono">Unlogged</span>
        ) : (
          (canReschedule || canEdit || canCancel) && (
            <div className="flex items-center gap-1">
              {canReschedule && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTap();
                    onReschedule!(quest.id);
                  }}
                  disabled={cancelling || completing || isCompleted}
                  className="size-9 flex items-center justify-center rounded-xl text-muted-foreground/70 hover:text-foreground hover:bg-muted/60 active:scale-[0.97] transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cobalt/35"
                  title="Reschedule to tomorrow"
                  aria-label={`Reschedule "${quest.title}" to tomorrow`}
                >
                  <CalendarClock className="size-4" aria-hidden="true" />
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTap();
                    onEdit!(quest);
                  }}
                  disabled={cancelling || completing || isCompleted}
                  className="size-9 flex items-center justify-center rounded-xl text-muted-foreground/70 hover:text-foreground hover:bg-muted/60 active:scale-[0.97] transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cobalt/35"
                  title="Edit task"
                  aria-label={`Edit task "${quest.title}"`}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                </button>
              )}
              {canCancel && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTap();
                    onCancel!(quest.id);
                  }}
                  disabled={cancelling || completing || isCompleted}
                  className="size-9 flex items-center justify-center rounded-xl text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 active:scale-[0.97] transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-destructive/35"
                  title="Delete task"
                  aria-label={`Delete task "${quest.title}"`}
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )
        )}
      </div>
    </motion.li>
  );
}

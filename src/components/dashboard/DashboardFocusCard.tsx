import { useState } from "react";
import { Check, ChevronRight, Lock, Pencil, Target } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { type Quest } from "@/types/quest";
import { soundEngine } from "@/hooks/useSoundEffects";
import { TIS_EASINGS, TIS_SPRINGS } from "@/lib/motion-tokens";
import { cn } from "@/lib/utils";
import { SwipeToComplete } from "./PrimaryActionPanel";

interface DashboardFocusCardProps {
  quest: Quest;
  completing?: boolean;
  onComplete: () => void;
  onEdit?: (quest: Quest) => void;
  completedGoalQuests?: number;
  horizonDays?: number;
}

export function DashboardFocusCard({
  quest,
  completing,
  onComplete,
  onEdit,
  completedGoalQuests = 0,
  horizonDays = 90,
}: DashboardFocusCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const [completionStage, setCompletionStage] = useState<"idle" | "complete">("idle");
  const isComplete = completionStage === "complete";
  const stepNumber = completedGoalQuests + 1;

  const handleActionComplete = () => {
    if (completing || completionStage !== "idle") return;
    if (shouldReduceMotion) {
      onComplete();
      return;
    }
    setCompletionStage("complete");
    setTimeout(() => {
      onComplete();
    }, 180);
  };

  return (
    <motion.section
      layout
      initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
      animate={
        isComplete && !shouldReduceMotion
          ? {
              scale: 0.985,
              y: -4,
              opacity: 0,
              transition: { duration: 0.18, ease: TIS_EASINGS.exitDecel },
            }
          : { scale: 1, opacity: 1, y: 0 }
      }
      exit={
        shouldReduceMotion
          ? { opacity: 0 }
          : {
              scale: 0.985,
              y: -4,
              opacity: 0,
              transition: { duration: 0.18, ease: TIS_EASINGS.exitDecel },
            }
      }
      transition={{ layout: TIS_SPRINGS.settle }}
      aria-labelledby="dashboard-focus-heading"
      className={cn(
        "relative isolate rounded-[20px] border border-border bg-card shadow-card p-5 sm:p-6 transition-colors duration-150",
        isComplete && "border-primary/50 bg-primary/10",
      )}
    >
      {/* Top bar: status tag on left, step ratio + edit button on right */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="size-2 rounded-full bg-primary shrink-0" aria-hidden="true" />
          <span className="text-[12px] font-medium text-kinetic-ink whitespace-nowrap">
            Primary focus
          </span>
          <span className="inline-flex items-center gap-1 text-[12px] font-mono text-muted-foreground whitespace-nowrap">
            <Lock className="size-3" aria-hidden="true" />
            <span>Locked</span>
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0 -mt-1.5 -mr-2">
          {quest.linkedToGoal && (
            <span className="font-mono text-[20px] sm:text-[24px] font-semibold leading-none tracking-tight text-foreground tabular-nums pr-1">
              {stepNumber}
              <span className="text-[13px] font-normal text-muted-foreground">
                /{horizonDays}
              </span>
            </span>
          )}
          {onEdit && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playTap();
                onEdit(quest);
              }}
              disabled={completing}
              aria-label={`Edit focus "${quest.title}"`}
              title="Edit focus"
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-[12px] text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Pencil className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Main focus commitment title */}
      <div className="mt-3 sm:mt-4 min-w-0">
        <h2
          id="dashboard-focus-heading"
          className={cn(
            "text-[20px] sm:text-[26px] font-semibold tracking-tight leading-snug text-foreground line-clamp-3 break-words",
            isComplete && "line-through text-muted-foreground",
          )}
        >
          {quest.title}
        </h2>

        {quest.linkedToGoal && (
          <div className="mt-2 flex items-center gap-1.5 text-[13px] text-muted-foreground min-w-0">
            <Target className="size-3.5 text-kinetic-ink shrink-0" aria-hidden="true" />
            <span className="truncate">{quest.goalName || "Primary goal"}</span>
          </div>
        )}
      </div>

      {/* Full-width tactile Slide-to-Complete bar */}
      <div className="mt-5 sm:mt-6">
        <SwipeToComplete
          key={quest.id}
          completing={Boolean(completing)}
          onComplete={handleActionComplete}
          linkedToGoal={Boolean(quest.linkedToGoal)}
          stepNumber={stepNumber}
          totalSteps={horizonDays}
          className="sm:w-full"
        />
      </div>
    </motion.section>
  );
}

interface DashboardFocusCompletedCardProps {
  quest: Quest;
  completedGoalQuests: number;
  horizonDays: number;
}

export function DashboardFocusCompletedCard({
  quest,
  completedGoalQuests,
  horizonDays,
}: DashboardFocusCompletedCardProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.99 }}
      transition={TIS_SPRINGS.settle}
      aria-labelledby="focus-complete-heading"
      className="rounded-[20px] border border-primary/35 bg-primary/[0.06] p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="size-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
            <Check className="size-3.5 stroke-[3]" aria-hidden="true" />
          </span>
          <span className="text-[12px] font-medium text-kinetic-ink">
            Focus complete
          </span>
        </div>

        {quest.linkedToGoal && (
          <span className="font-mono text-[20px] font-semibold leading-none text-foreground tabular-nums">
            {completedGoalQuests}
            <span className="text-[13px] font-normal text-muted-foreground">
              /{horizonDays}
            </span>
          </span>
        )}
      </div>

      <h2
        id="focus-complete-heading"
        className="mt-3 text-[20px] sm:text-[24px] font-semibold tracking-tight leading-snug text-foreground break-words"
      >
        {quest.title}
      </h2>

      {quest.linkedToGoal && quest.goalName && (
        <div className="mt-2 flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <Target className="size-3.5 text-kinetic-ink shrink-0" aria-hidden="true" />
          <span className="truncate">{quest.goalName}</span>
        </div>
      )}
    </motion.section>
  );
}

interface DashboardFocusOpenCardProps {
  onChooseQuest: () => void;
}

export function DashboardFocusOpenCard({ onChooseQuest }: DashboardFocusOpenCardProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.99 }}
      transition={TIS_SPRINGS.settle}
      aria-labelledby="focus-open-heading"
      className="rounded-[20px] border border-dashed border-primary/40 bg-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="min-w-0">
        <span className="text-[12px] font-medium text-kinetic-ink">
          Primary focus open
        </span>
        <h2
          id="focus-open-heading"
          className="mt-1 text-[20px] font-semibold tracking-tight text-foreground"
        >
          Pick one focus for today
        </h2>
      </div>
      <Button
        onClick={onChooseQuest}
        className="rounded-[12px] px-5 min-h-[44px] text-[14px] font-medium bg-primary hover:bg-primary-hover text-primary-foreground shrink-0 active:scale-[0.98] whitespace-nowrap"
      >
        <span>Set focus</span>
        <ChevronRight className="size-4 ml-1" aria-hidden="true" />
      </Button>
    </motion.section>
  );
}

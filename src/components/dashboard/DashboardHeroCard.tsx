import { useId, useState } from "react";
import { Check, Pencil } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { type Quest } from "@/types/quest";
import { soundEngine } from "@/hooks/useSoundEffects";
import { TIS_EASINGS, TIS_SPRINGS } from "@/lib/motion-tokens";
import { cn } from "@/lib/utils";
import { SwipeToComplete } from "./PrimaryActionPanel";

type HeroFocusState =
  | { kind: "active"; quest: Quest }
  | { kind: "completed"; quest: Quest }
  | { kind: "open" }
  | { kind: "closure"; completedToday: number }
  | { kind: "recovery"; lastMissedQuest?: Quest };

interface DashboardHeroCardProps {
  focusState: HeroFocusState;
  completing: boolean;
  onComplete: (questId: string) => void;
  onEdit: (quest: Quest) => void;
  onChooseQuest: () => void;
  onRecommit: (quest: Quest) => void;
  goalLabel?: string;
  completedGoalQuests: number;
  projectedFinish: string;
  finishDeltaLabel: string;
  isPositiveDelta: boolean;
  elapsedDays: number;
  resolvedHorizonDays: number;
  bufferDaysRemaining: number;
  bufferDaysTotal: number;
  bufferSentence?: string | null;
  followThroughRate: number | null;
}

/**
 * Single Focus Card:
 * Today's focus title, slide-to-complete, thin "Day X of Y" progress line,
 * projected finish date with the flex-day sentence directly beneath it,
 * and the flex days band.
 */
export function DashboardHeroCard({
  focusState,
  completing,
  onComplete,
  onEdit,
  onChooseQuest,
  onRecommit,
  goalLabel,
  completedGoalQuests,
  projectedFinish,
  finishDeltaLabel,
  isPositiveDelta,
  elapsedDays,
  resolvedHorizonDays,
  bufferDaysRemaining,
  bufferDaysTotal,
  bufferSentence,
}: DashboardHeroCardProps) {
  const hatchId = useId().replace(/:/g, "");
  const shouldReduceMotion = useReducedMotion();
  const [completionStage, setCompletionStage] = useState<"idle" | "complete">("idle");

  const safeHorizon = Math.max(1, resolvedHorizonDays);
  const progressRatio = Math.min(1, Math.max(0, elapsedDays / safeHorizon));
  const safeBufferTotal = Math.max(1, bufferDaysTotal);
  const safeBufferRemaining = Math.max(0, Math.min(safeBufferTotal, bufferDaysRemaining));

  const isCompletingActive = completionStage === "complete";

  const handleActionComplete = (questId: string) => {
    if (completing || completionStage !== "idle") return;
    if (shouldReduceMotion) {
      onComplete(questId);
      return;
    }
    setCompletionStage("complete");
    setTimeout(() => {
      setCompletionStage("idle");
      onComplete(questId);
    }, 180);
  };

  return (
    <motion.section
      layout
      initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ layout: TIS_SPRINGS.settle, duration: 0.3, ease: TIS_EASINGS.exitDecel }}
      aria-label="Primary focus and finish date"
      className={cn(
        "rounded-[20px] bg-card p-6 sm:p-8 space-y-6 transition-colors duration-200",
        isCompletingActive && "ring-1 ring-primary",
      )}
    >
        {/* ── 1. Focus Title + Primary Action ── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] font-medium text-muted-foreground truncate">
            {goalLabel || (focusState.kind === "completed" ? "Focus complete" : "Today's focus")}
          </span>

          {focusState.kind === "active" && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playTap();
                onEdit(focusState.quest);
              }}
              disabled={completing}
              aria-label={`Edit focus "${focusState.quest.title}"`}
              title="Edit focus"
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] -my-2 -mr-2 rounded-[12px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors active:scale-[0.98] disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Pencil className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {focusState.kind === "active" && (
          <div className="space-y-6">
            <h1
              className={cn(
                "text-[26px] sm:text-[32px] font-semibold tracking-[-0.02em] leading-[1.15] text-foreground line-clamp-3",
                isCompletingActive && "line-through text-muted-foreground",
              )}
            >
              {focusState.quest.title}
            </h1>

            <SwipeToComplete
              key={focusState.quest.id}
              completing={completing}
              onComplete={() => handleActionComplete(focusState.quest.id)}
              linkedToGoal={Boolean(focusState.quest.linkedToGoal)}
              stepNumber={completedGoalQuests + 1}
              totalSteps={safeHorizon}
              accentHandle
              className="sm:w-full"
            />
          </div>
        )}

        {focusState.kind === "completed" && (
          <div className="flex items-start gap-3 py-1">
            <span className="mt-0.5 size-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
              <Check className="size-4 stroke-[2.75]" aria-hidden="true" />
            </span>
            <h1 className="text-[24px] sm:text-[28px] font-semibold tracking-[-0.02em] leading-[1.18] text-foreground">
              {focusState.quest.title}
            </h1>
          </div>
        )}

        {focusState.kind === "open" && (
          <div className="space-y-4">
            <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.02em] leading-[1.18] text-foreground">
              Pick one focus for today
            </h1>
            <Button
              onClick={onChooseQuest}
              className="rounded-[12px] px-6 min-h-[48px] text-[15px] font-semibold bg-primary hover:bg-primary-hover text-primary-foreground active:scale-[0.98] whitespace-nowrap"
            >
              Set focus
            </Button>
          </div>
        )}

        {focusState.kind === "closure" && (
          <div className="flex items-center gap-3 py-1">
            <span className="size-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
              <Check className="size-4 stroke-[2.75]" aria-hidden="true" />
            </span>
            <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.02em] text-foreground">
              Done for today
            </h1>
          </div>
        )}

        {focusState.kind === "recovery" && (
          <div className="space-y-4">
            <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.02em] leading-[1.18] text-foreground">
              Set a focus for today
            </h1>
            <div className="flex flex-wrap items-center gap-3">
              {focusState.lastMissedQuest && !focusState.lastMissedQuest.seriesId && (
                <Button
                  variant="outline"
                  onClick={() => onRecommit(focusState.lastMissedQuest!)}
                  className="min-h-[48px] px-5 rounded-[12px] text-[14px] font-medium active:scale-[0.98] whitespace-nowrap"
                >
                  Recommit
                </Button>
              )}
              <Button
                onClick={onChooseQuest}
                className="min-h-[48px] rounded-[12px] px-6 text-[15px] font-semibold bg-primary hover:bg-primary-hover text-primary-foreground active:scale-[0.98] whitespace-nowrap"
              >
                Set focus
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* ── 2. Thin "Day X of Y" progress line ── */}
      <div className="space-y-2 pt-2">
        <div className="flex items-center justify-between gap-3 text-[13px] font-mono tabular-nums">
          <span className="text-foreground font-medium">
            Day {elapsedDays} of {safeHorizon}
          </span>
          <span className="text-muted-foreground">{Math.round(progressRatio * 100)}%</span>
        </div>
        <div
          className="h-1.5 w-full rounded-full bg-muted overflow-hidden"
          role="progressbar"
          aria-valuenow={elapsedDays}
          aria-valuemin={0}
          aria-valuemax={safeHorizon}
          aria-label={`Day ${elapsedDays} of ${safeHorizon}`}
        >
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${Math.max(2, progressRatio * 100)}%` }}
          />
        </div>
      </div>

      {/* ── 3. Finish date, then what protects it ── */}
      <div className="space-y-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <span className="font-mono text-[26px] sm:text-[30px] font-semibold tracking-tight text-foreground leading-none tabular-nums">
              {projectedFinish}
            </span>
            <span
              className={cn(
                "text-[12px] font-mono font-medium px-2.5 py-0.5 rounded-full whitespace-nowrap",
                isPositiveDelta
                  ? "bg-muted text-foreground"
                  : "bg-foreground/15 text-foreground",
              )}
            >
              {finishDeltaLabel}
            </span>
          </div>
          {bufferSentence && (
            <p className="text-[15px] text-muted-foreground leading-snug">
              {bufferSentence}
            </p>
          )}
        </div>

        <svg className="sr-only" width="0" height="0" aria-hidden="true">
          <defs>
            <pattern
              id={hatchId}
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="6"
                stroke="hsl(var(--foreground) / 0.16)"
                strokeWidth="2"
              />
            </pattern>
          </defs>
        </svg>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="img"
          aria-label={`${safeBufferRemaining} of ${safeBufferTotal} flex days remaining`}
        >
          {Array.from({ length: safeBufferTotal }, (_, index) => {
            const isRemaining = index < safeBufferRemaining;
            return (
              <span
                key={index}
                className={cn(
                  "h-3.5 rounded-[4px] overflow-hidden transition-colors duration-150",
                  safeBufferTotal <= 12 ? "flex-1 min-w-[10px]" : "w-3",
                  isRemaining ? "bg-primary" : "bg-muted",
                )}
              >
                {!isRemaining && (
                  <svg className="w-full h-full block" aria-hidden="true">
                    <rect width="100%" height="100%" fill={`url(#${hatchId})`} />
                  </svg>
                )}
              </span>
            );
          })}
        </div>
      </div>
    </motion.section>
  );
}

import { useState } from "react";
import { Check, Target } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { type Quest } from "@/types/quest";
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
  onChooseQuest: () => void;
  onRecommit: (quest: Quest) => void;
  goalLabel?: string;
  completedGoalQuests: number;
  projectedFinish: string;
  finishDeltaLabel: string;
  isPositiveDelta: boolean;
  elapsedDays: number;
  daysRemaining?: number;
  resolvedHorizonDays: number;
  bufferDaysRemaining: number;
  bufferDaysTotal: number;
  bufferSentence?: string | null;
  followThroughRate: number | null;
}

const DIAL_CX = 140;
const DIAL_CY = 128;
const ARC_RADIUS = 96;
const ARC_START_DEG = 148;
const ARC_END_DEG = 392;

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, radius: number, startDeg: number, endDeg: number) {
  const start = polarToCartesian(cx, cy, radius, startDeg);
  const end = polarToCartesian(cx, cy, radius, endDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

/**
 * Unboxed radial goal dial (days completed vs. days remaining till the goal)
 * paired with a focused task action card showing the goal calmly alongside the task.
 */
export function DashboardHeroCard({
  focusState,
  completing,
  onComplete,
  onChooseQuest,
  onRecommit,
  goalLabel,
  completedGoalQuests,
  projectedFinish,
  finishDeltaLabel,
  isPositiveDelta,
  daysRemaining,
  resolvedHorizonDays,
  bufferSentence,
}: DashboardHeroCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const [completionStage, setCompletionStage] = useState<"idle" | "complete">("idle");

  const safeHorizon = Math.max(1, resolvedHorizonDays);
  const safeCompleted = Math.max(0, Math.min(safeHorizon, completedGoalQuests));
  const completedRatio = safeCompleted / safeHorizon;
  const safeDaysLeft =
    daysRemaining !== undefined ? Math.max(0, daysRemaining) : Math.max(0, safeHorizon - safeCompleted);

  const isCompletingActive = completionStage === "complete";

  const spanDeg = ARC_END_DEG - ARC_START_DEG;
  const progressEndDeg = ARC_START_DEG + spanDeg * Math.max(0.015, completedRatio);

  const trackPath = describeArc(DIAL_CX, DIAL_CY, ARC_RADIUS, ARC_START_DEG, ARC_END_DEG);
  const progressPath = describeArc(DIAL_CX, DIAL_CY, ARC_RADIUS, ARC_START_DEG, progressEndDeg);
  const pointerPos = polarToCartesian(DIAL_CX, DIAL_CY, ARC_RADIUS, progressEndDeg);

  const startLabelPos = polarToCartesian(DIAL_CX, DIAL_CY, ARC_RADIUS, ARC_START_DEG);
  const endLabelPos = polarToCartesian(DIAL_CX, DIAL_CY, ARC_RADIUS, ARC_END_DEG);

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

  const showGoalInActiveCard =
    Boolean(goalLabel) && focusState.kind === "active" && Boolean(focusState.quest.linkedToGoal);
  const showGoalInCompletedCard =
    Boolean(goalLabel) && focusState.kind === "completed" && Boolean(focusState.quest.linkedToGoal);

  return (
    <motion.section
      layout
      initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ layout: TIS_SPRINGS.settle, duration: 0.3, ease: TIS_EASINGS.exitDecel }}
      aria-label="Goal progress and today's focus"
      className="py-1 sm:py-3"
    >
      {/* ── 1. Enlarged Radial Dial: Days Completed vs. Days Remaining ── */}
      <div className="flex flex-col items-center">
        <div
          className="relative w-full max-w-[356px] sm:max-w-[392px]"
          role="img"
          aria-label={`${safeCompleted} days completed, ${safeDaysLeft} days remaining, projected finish ${projectedFinish}, ${finishDeltaLabel}`}
        >
          <svg
            viewBox="24 12 232 182"
            className="w-full h-auto block overflow-visible"
            aria-hidden="true"
          >
            {/* Subtle quarter milestone ticks on inner edge */}
            {[0.25, 0.5, 0.75].map((fraction) => {
              const deg = ARC_START_DEG + spanDeg * fraction;
              const inner = polarToCartesian(DIAL_CX, DIAL_CY, ARC_RADIUS - 18, deg);
              const outer = polarToCartesian(DIAL_CX, DIAL_CY, ARC_RADIUS - 11, deg);
              return (
                <line
                  key={`milestone-${fraction}`}
                  x1={inner.x.toFixed(2)}
                  y1={inner.y.toFixed(2)}
                  x2={outer.x.toFixed(2)}
                  y2={outer.y.toFixed(2)}
                  stroke="hsl(var(--muted-foreground) / 0.3)"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              );
            })}

            {/* Remaining days arc track */}
            <path
              d={trackPath}
              fill="none"
              stroke="hsl(var(--muted))"
              strokeWidth="12"
              strokeLinecap="round"
            />

            {/* Completed days emerald arc */}
            {safeCompleted > 0 && (
              <path
                d={progressPath}
                fill="none"
                stroke="hsl(var(--primary))"
                strokeWidth="12"
                strokeLinecap="round"
              />
            )}

            {/* Live tip marker */}
            <circle
              cx={pointerPos.x.toFixed(2)}
              cy={pointerPos.y.toFixed(2)}
              r="6.5"
              fill="hsl(var(--background))"
              stroke={safeCompleted > 0 ? "hsl(var(--primary))" : "hsl(var(--muted-foreground))"}
              strokeWidth="3"
            />

            {/* Start / Goal day anchors */}
            <text
              x={startLabelPos.x.toFixed(2)}
              y={(startLabelPos.y + 20).toFixed(2)}
              textAnchor="middle"
              fill="hsl(var(--muted-foreground))"
              fontSize="10"
              className="font-mono"
            >
              0
            </text>
            <text
              x={endLabelPos.x.toFixed(2)}
              y={(endLabelPos.y + 20).toFixed(2)}
              textAnchor="middle"
              fill="hsl(var(--muted-foreground))"
              fontSize="10"
              className="font-mono"
            >
              {safeHorizon}
            </text>
          </svg>

          {/* Center readout: days completed & days remaining clearly featured */}
          <div className="pointer-events-none absolute inset-x-0 bottom-[26px] sm:bottom-[30px] flex flex-col items-center text-center">
            <div className="flex items-baseline gap-4 tabular-nums">
              <div className="flex flex-col items-center">
                <span className="font-mono text-[28px] sm:text-[32px] font-semibold tracking-tight text-foreground leading-none">
                  {safeCompleted}
                </span>
                <span className="mt-1 text-[11px] font-medium text-muted-foreground">
                  done
                </span>
              </div>

              <span className="h-7 w-px bg-border self-center" aria-hidden="true" />

              <div className="flex flex-col items-center">
                <span className="font-mono text-[28px] sm:text-[32px] font-semibold tracking-tight text-foreground leading-none">
                  {safeDaysLeft}
                </span>
                <span className="mt-1 text-[11px] font-medium text-muted-foreground">
                  left
                </span>
              </div>
            </div>

            <span className="mt-3 font-mono text-[13px] font-medium text-foreground/90 tabular-nums">
              {projectedFinish}
            </span>
            <span className="mt-1 inline-flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
              <span
                className={cn(
                  "size-1.5 rounded-full shrink-0",
                  isPositiveDelta ? "bg-primary" : "bg-foreground/60",
                )}
                aria-hidden="true"
              />
              <span>{finishDeltaLabel}</span>
            </span>
          </div>
        </div>

        {bufferSentence && (
          <p className="mt-3 text-center text-balance text-[14px] text-muted-foreground leading-[1.45] max-w-[34ch]">
            {bufferSentence}
          </p>
        )}
      </div>

      {/* ── 2. Cohesive Task Action Card (quiet goal paired right with the bold task) ── */}
      {focusState.kind === "active" && (
        <div className="mt-6 rounded-[20px] border border-border bg-card p-4 sm:p-5 space-y-4">
          <div className="min-w-0 space-y-1">
            {showGoalInActiveCard && (
              <p className="flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground min-w-0">
                <Target className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{goalLabel}</span>
              </p>
            )}
            <h1
              className={cn(
                "min-w-0 text-balance text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] leading-[1.28] text-foreground line-clamp-3 break-words",
                isCompletingActive && "line-through text-muted-foreground",
              )}
            >
              {focusState.quest.title}
            </h1>
          </div>

          <SwipeToComplete
            key={focusState.quest.id}
            completing={completing}
            onComplete={() => handleActionComplete(focusState.quest.id)}
            linkedToGoal={Boolean(focusState.quest.linkedToGoal)}
            stepNumber={completedGoalQuests + 1}
            totalSteps={safeHorizon}
            className="sm:w-full"
          />
        </div>
      )}

      {focusState.kind === "completed" && (
        <div className="mt-6 rounded-[20px] border border-border bg-card p-4 sm:p-5 flex items-start gap-3">
          <span
            className={cn(
              "size-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0",
              showGoalInCompletedCard ? "mt-5" : "mt-0.5",
            )}
          >
            <Check className="size-3.5 stroke-[2.75]" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            {showGoalInCompletedCard && (
              <p className="flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground min-w-0">
                <Target className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{goalLabel}</span>
              </p>
            )}
            <h1 className="min-w-0 text-[18px] sm:text-[20px] font-semibold tracking-[-0.015em] leading-[1.28] text-foreground line-clamp-2">
              {focusState.quest.title}
            </h1>
          </div>
        </div>
      )}

      {focusState.kind === "open" && (
        <div className="mt-6 rounded-[20px] border border-border bg-card p-5 space-y-4 text-center">
          {goalLabel && (
            <p className="inline-flex items-center justify-center gap-1.5 text-[13px] font-medium text-muted-foreground max-w-full">
              <Target className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{goalLabel}</span>
            </p>
          )}
          <h1 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] leading-[1.25] text-foreground">
            Pick one focus for today
          </h1>
          <Button
            onClick={onChooseQuest}
            className="w-full rounded-full min-h-[48px] text-[15px] font-semibold bg-primary hover:bg-primary-hover text-primary-foreground active:scale-[0.98] whitespace-nowrap"
          >
            Set focus
          </Button>
        </div>
      )}

      {focusState.kind === "closure" && (
        <div className="mt-6 rounded-[20px] border border-border bg-card p-5 flex items-center justify-center gap-3">
          <span className="size-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
            <Check className="size-3.5 stroke-[2.75]" aria-hidden="true" />
          </span>
          <h1 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-foreground">
            Done for today
          </h1>
        </div>
      )}

      {focusState.kind === "recovery" && (
        <div className="mt-6 rounded-[20px] border border-border bg-card p-5 space-y-4 text-center">
          {goalLabel && (
            <p className="inline-flex items-center justify-center gap-1.5 text-[13px] font-medium text-muted-foreground max-w-full">
              <Target className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{goalLabel}</span>
            </p>
          )}
          <h1 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] leading-[1.25] text-foreground">
            Set a focus for today
          </h1>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {focusState.lastMissedQuest && !focusState.lastMissedQuest.seriesId && (
              <Button
                variant="outline"
                onClick={() => onRecommit(focusState.lastMissedQuest!)}
                className="min-h-[48px] px-6 rounded-full text-[14px] font-medium active:scale-[0.98] whitespace-nowrap"
              >
                Recommit
              </Button>
            )}
            <Button
              onClick={onChooseQuest}
              className="min-h-[48px] rounded-full px-8 text-[15px] font-semibold bg-primary hover:bg-primary-hover text-primary-foreground active:scale-[0.98] whitespace-nowrap"
            >
              Set focus
            </Button>
          </div>
        </div>
      )}
    </motion.section>
  );
}

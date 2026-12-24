import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, ChevronRight, Lock, Pencil, RotateCcw } from "lucide-react";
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

const ARC_TICK_COUNT = 28;
const ARC_START_DEG = -205;
const ARC_SWEEP_DEG = 230;
const ARC_CX = 150;
const ARC_CY = 128;
const ARC_INNER_R = 96;
const ARC_OUTER_R = 114;

export function DashboardHeroCard({
  focusState,
  completing,
  onComplete,
  onEdit,
  onChooseQuest,
  onRecommit,
  completedGoalQuests,
  projectedFinish,
  finishDeltaLabel,
  isPositiveDelta,
  elapsedDays,
  resolvedHorizonDays,
  bufferDaysRemaining,
  bufferDaysTotal,
  bufferSentence,
  followThroughRate,
}: DashboardHeroCardProps) {
  const hatchId = useId().replace(/:/g, "");
  const shouldReduceMotion = useReducedMotion();
  const [completionStage, setCompletionStage] = useState<"idle" | "complete">("idle");

  const safeHorizon = Math.max(1, resolvedHorizonDays);
  const progressRatio = Math.min(1, Math.max(0, elapsedDays / safeHorizon));
  const filledTicks = Math.round(progressRatio * ARC_TICK_COUNT);
  const activeTickIndex =
    filledTicks > 0 ? Math.min(ARC_TICK_COUNT - 1, filledTicks - 1) : 0;
  const safeBufferTotal = Math.max(1, bufferDaysTotal);
  const safeBufferRemaining = Math.max(0, Math.min(safeBufferTotal, bufferDaysRemaining));

  const dateLen = projectedFinish.trim().length;
  const finishFontClass =
    dateLen >= 10
      ? "text-[20px] sm:text-[24px]"
      : dateLen >= 7
        ? "text-[24px] sm:text-[28px]"
        : "text-[28px] sm:text-[32px]";

  const startRad = (ARC_START_DEG * Math.PI) / 180;
  const endRad = ((ARC_START_DEG + ARC_SWEEP_DEG) * Math.PI) / 180;
  const startLabelX = ARC_CX + Math.cos(startRad) * (ARC_OUTER_R + 6);
  const startLabelY = ARC_CY + Math.sin(startRad) * (ARC_OUTER_R + 6) + 16;
  const endLabelX = ARC_CX + Math.cos(endRad) * (ARC_OUTER_R + 6);
  const endLabelY = ARC_CY + Math.sin(endRad) * (ARC_OUTER_R + 6) + 16;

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
      initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ layout: TIS_SPRINGS.settle, duration: 0.28, ease: TIS_EASINGS.exitDecel }}
      aria-label="Primary focus and trajectory instrument"
      className={cn(
        "relative isolate rounded-[20px] border border-border bg-card p-5 sm:p-7 transition-colors duration-150",
        isCompletingActive && "border-primary/50 bg-primary/[0.06]",
      )}
    >
      {/* Top chrome row: status on left, Curve link + optional Edit on right */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={cn(
              "size-2 rounded-full shrink-0",
              focusState.kind === "active" || focusState.kind === "completed" || focusState.kind === "closure"
                ? "bg-primary"
                : "bg-muted-foreground/50",
            )}
            aria-hidden="true"
          />
          <span className="text-[12px] font-medium text-kinetic-ink whitespace-nowrap">
            {focusState.kind === "completed"
              ? "Focus complete"
              : focusState.kind === "closure"
                ? "Done for today"
                : focusState.kind === "recovery"
                  ? "Open today"
                  : focusState.kind === "open"
                    ? "Focus open"
                    : "Primary focus"}
          </span>
          {focusState.kind === "active" && (
            <span
              className="inline-flex items-center text-muted-foreground shrink-0"
              title="Locked for today"
              aria-label="Locked for today"
            >
              <Lock className="size-3" aria-hidden="true" />
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 -my-2 -mr-1">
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
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-[12px] text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors active:scale-[0.97] disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Pencil className="size-4" aria-hidden="true" />
            </button>
          )}
          <Button
            asChild
            variant="ghost"
            className="min-h-[44px] px-2.5 rounded-[12px] text-[13px] font-medium text-kinetic-ink active:scale-[0.98] whitespace-nowrap"
          >
            <Link to="/journey">
              <span>Journey</span>
              <ChevronRight className="size-3.5 ml-0.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>

      {/* HERO BEZEL ARC GAUGE (Centerpiece of the instrument) */}
      <div className="relative mt-2 sm:mt-3 mx-auto w-full max-w-[330px] aspect-[300/202]">
        <svg
          viewBox="0 0 300 202"
          className="w-full h-full overflow-visible"
          role="img"
          aria-label={`Cycle progress: ${elapsedDays} of ${safeHorizon} days elapsed`}
        >
          {Array.from({ length: ARC_TICK_COUNT }, (_, i) => {
            const angleDeg =
              ARC_START_DEG + (i / (ARC_TICK_COUNT - 1)) * ARC_SWEEP_DEG;
            const rad = (angleDeg * Math.PI) / 180;
            const isActive = i === activeTickIndex && filledTicks > 0;
            const isFilled = i < filledTicks;
            const innerR = isActive ? ARC_INNER_R - 2 : ARC_INNER_R;
            const outerR = isActive ? ARC_OUTER_R + 6 : ARC_OUTER_R;
            const x1 = ARC_CX + Math.cos(rad) * innerR;
            const y1 = ARC_CY + Math.sin(rad) * innerR;
            const x2 = ARC_CX + Math.cos(rad) * outerR;
            const y2 = ARC_CY + Math.sin(rad) * outerR;

            return (
              <line
                key={i}
                x1={x1.toFixed(2)}
                y1={y1.toFixed(2)}
                x2={x2.toFixed(2)}
                y2={y2.toFixed(2)}
                stroke={
                  isActive
                    ? "hsl(var(--primary))"
                    : isFilled
                      ? "hsl(var(--primary) / 0.72)"
                      : "hsl(var(--muted-foreground) / 0.22)"
                }
                strokeWidth={isActive ? "7" : "5.5"}
                strokeLinecap="round"
              />
            );
          })}

          <text
            x={startLabelX.toFixed(1)}
            y={startLabelY.toFixed(1)}
            textAnchor="middle"
            className="fill-muted-foreground font-mono text-[11px]"
            aria-hidden="true"
          >
            1
          </text>
          <text
            x={endLabelX.toFixed(1)}
            y={endLabelY.toFixed(1)}
            textAnchor="middle"
            className="fill-muted-foreground font-mono text-[11px]"
            aria-hidden="true"
          >
            {safeHorizon}
          </text>
        </svg>

        <div className="absolute inset-x-0 top-[56%] -translate-y-1/2 flex flex-col items-center text-center pointer-events-none px-12 sm:px-14">
          <span className="text-[11px] sm:text-[12px] font-medium text-muted-foreground whitespace-nowrap">
            Projected finish
          </span>
          <span
            className={cn(
              "mt-1 font-mono font-semibold tracking-tight text-foreground leading-none tabular-nums whitespace-nowrap max-w-full",
              finishFontClass,
            )}
          >
            {projectedFinish}
          </span>
          <span
            className={cn(
              "mt-2 inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-mono font-medium leading-tight whitespace-nowrap",
              isPositiveDelta
                ? "border-primary/35 bg-primary/10 text-kinetic-ink"
                : "border-border bg-muted text-muted-foreground",
            )}
          >
            {finishDeltaLabel}
          </span>
        </div>
      </div>

      {/* ACTION ZONE — physically docked right beneath the bezel */}
      <div className="mt-1 sm:mt-2 text-center sm:text-left">
        {focusState.kind === "active" && (
          <div className="space-y-4">
            <h2
              className={cn(
                "text-[20px] sm:text-[22px] font-semibold tracking-tight leading-snug text-foreground text-center line-clamp-2",
                isCompletingActive && "line-through text-muted-foreground",
              )}
            >
              {focusState.quest.title}
            </h2>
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
          <div className="flex flex-col items-center gap-2.5 py-1">
            <div className="inline-flex items-center gap-2 text-foreground">
              <span className="size-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                <Check className="size-3.5 stroke-[3]" aria-hidden="true" />
              </span>
              <h2 className="text-[18px] sm:text-[20px] font-semibold tracking-tight leading-snug">
                {focusState.quest.title}
              </h2>
            </div>
          </div>
        )}

        {focusState.kind === "open" && (
          <div className="flex flex-col items-center gap-3 py-1">
            <h2 className="text-[18px] font-semibold tracking-tight text-foreground">
              Pick one focus for today
            </h2>
            <Button
              onClick={onChooseQuest}
              className="rounded-[12px] px-5 min-h-[44px] text-[14px] font-medium bg-primary hover:bg-primary-hover text-primary-foreground active:scale-[0.98] whitespace-nowrap"
            >
              <span>Set focus</span>
              <ChevronRight className="size-4 ml-1" aria-hidden="true" />
            </Button>
          </div>
        )}

        {focusState.kind === "closure" && (
          <div className="flex flex-col items-center gap-1.5 py-1">
            <span className="size-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
              <Check className="size-4 stroke-[3]" aria-hidden="true" />
            </span>
            <h2 className="text-[18px] font-semibold tracking-tight text-foreground">
              Done for today
            </h2>
          </div>
        )}

        {focusState.kind === "recovery" && (
          <div className="flex flex-col items-center gap-3 py-1">
            <h2 className="text-[18px] font-semibold tracking-tight text-foreground">
              Set a focus for today
            </h2>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {focusState.lastMissedQuest && !focusState.lastMissedQuest.seriesId && (
                <Button
                  variant="outline"
                  onClick={() => onRecommit(focusState.lastMissedQuest!)}
                  className="min-h-[44px] rounded-[12px] text-[13px] font-medium active:scale-[0.98] whitespace-nowrap"
                >
                  <RotateCcw className="size-3.5 mr-1.5" aria-hidden="true" />
                  Recommit
                </Button>
              )}
              <Button
                onClick={onChooseQuest}
                className="min-h-[44px] rounded-[12px] px-5 text-[14px] font-medium bg-primary hover:bg-primary-hover text-primary-foreground active:scale-[0.98] whitespace-nowrap"
              >
                <span>Set focus</span>
                <ArrowRight className="size-4 ml-1.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* INTEGRATED TELEMETRY FOOTER (Cycle · Follow-through + Buffer capsules) */}
      <div className="mt-6 pt-5 border-t border-border/60 space-y-5">
        <div className="grid grid-cols-2 divide-x divide-border/60 text-center">
          <div className="px-2">
            <div className="font-mono text-[18px] font-semibold text-foreground tabular-nums leading-tight">
              {elapsedDays}
              <span className="text-[12px] font-normal text-muted-foreground">
                /{safeHorizon}
              </span>
            </div>
            <div className="text-[12px] text-muted-foreground mt-1">Days</div>
          </div>
          <div className="px-2">
            <div className="font-mono text-[18px] font-semibold text-foreground tabular-nums leading-tight">
              {followThroughRate !== null ? `${followThroughRate}%` : "—"}
            </div>
            <div className="text-[12px] text-muted-foreground mt-1">Follow-through</div>
          </div>
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-2 mb-1">
            <span className="text-[13px] font-medium text-foreground">Flex days</span>
            <span className="font-mono text-[12px] font-semibold text-kinetic-ink tabular-nums">
              {safeBufferRemaining}/{safeBufferTotal}
            </span>
          </div>
          {bufferSentence && (
            <p className="text-[13px] text-muted-foreground mb-2.5 leading-snug">
              {bufferSentence}
            </p>
          )}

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
            aria-label={`${safeBufferRemaining} of ${safeBufferTotal} flex buffer days remaining`}
          >
            {Array.from({ length: safeBufferTotal }, (_, index) => {
              const isRemaining = index < safeBufferRemaining;
              return (
                <span
                  key={index}
                  className={cn(
                    "h-5 rounded-[4px] overflow-hidden transition-colors duration-150",
                    safeBufferTotal <= 12 ? "flex-1 min-w-[10px]" : "w-3",
                    isRemaining ? "bg-primary" : "bg-muted border border-border/60",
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
      </div>
    </motion.section>
  );
}

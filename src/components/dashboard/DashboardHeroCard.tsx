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

const ARC_TICK_COUNT = 28;
const ARC_START_DEG = -205;
const ARC_SWEEP_DEG = 230;
const ARC_CX = 150;
const ARC_CY = 128;
const ARC_INNER_R = 96;
const ARC_OUTER_R = 114;

/**
 * Unified Frosted-Glass Hero Centerpiece:
 * Focus title, tactile glass Swipe-to-Complete, precision Bezel Dial,
 * glass metric tiles, and Flex days bar all live as ONE cohesive instrument.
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
      ? "text-[18px] sm:text-[20px]"
      : dateLen >= 7
        ? "text-[21px] sm:text-[24px]"
        : "text-[24px] sm:text-[26px]";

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
      initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ layout: TIS_SPRINGS.settle, duration: 0.3, ease: TIS_EASINGS.exitDecel }}
      aria-label="Primary focus and trajectory instrument"
      className={cn(
        "relative isolate overflow-hidden rounded-[24px] border border-foreground/[0.14] dark:border-foreground/[0.16] bg-card/55 dark:bg-card/40 backdrop-blur-2xl backdrop-saturate-[160%] shadow-[inset_0_1px_0_0_hsl(var(--card)/0.95),inset_0_0_0_1px_hsl(var(--foreground)/0.03),0_22px_56px_-22px_hsl(var(--foreground)/0.18)] dark:shadow-[inset_0_1px_0_0_hsl(var(--foreground)/0.22),inset_0_0_0_1px_hsl(var(--foreground)/0.04),0_26px_64px_-22px_hsl(var(--background)/0.92)] p-5 sm:p-7 transition-colors duration-200",
        isCompletingActive && "border-primary/45 bg-primary/[0.08]",
      )}
    >
      {/* Internal optical top-edge sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-48 w-[420px] rounded-full bg-[radial-gradient(ellipse,hsl(var(--foreground)/0.11)_0%,transparent_70%)] dark:bg-[radial-gradient(ellipse,hsl(var(--foreground)/0.14)_0%,transparent_70%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-foreground/[0.22] dark:via-foreground/[0.34] to-transparent"
      />

      {/* ── 1. Unified Header & Focus Action ── */}
      <div className="relative z-10 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12px] font-medium text-muted-foreground truncate">
            {goalLabel || (focusState.kind === "completed" ? "Focus complete" : "Primary focus")}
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
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] -my-2 -mr-2 rounded-[12px] text-muted-foreground hover:text-foreground hover:bg-foreground/[0.06] transition-colors active:scale-[0.98] disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Pencil className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {focusState.kind === "active" && (
          <div className="space-y-5">
            <h1
              className={cn(
                "text-[24px] sm:text-[30px] font-semibold tracking-[-0.02em] leading-[1.16] text-foreground line-clamp-3",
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
            <span className="mt-0.5 size-7 rounded-full bg-primary/15 border border-primary/35 text-kinetic-ink flex items-center justify-center shrink-0">
              <Check className="size-4 stroke-[2.75]" aria-hidden="true" />
            </span>
            <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em] leading-[1.2] text-foreground">
              {focusState.quest.title}
            </h1>
          </div>
        )}

        {focusState.kind === "open" && (
          <div className="space-y-4">
            <h1 className="text-[24px] sm:text-[28px] font-semibold tracking-[-0.02em] leading-[1.18] text-foreground">
              Pick one focus for today
            </h1>
            <Button
              onClick={onChooseQuest}
              className="rounded-[12px] px-6 min-h-[48px] text-[15px] font-medium bg-primary hover:bg-primary-hover text-primary-foreground active:scale-[0.98] whitespace-nowrap"
            >
              Set focus
            </Button>
          </div>
        )}

        {focusState.kind === "closure" && (
          <div className="flex items-center gap-3 py-1">
            <span className="size-7 rounded-full bg-primary/15 border border-primary/35 text-kinetic-ink flex items-center justify-center shrink-0">
              <Check className="size-4 stroke-[2.75]" aria-hidden="true" />
            </span>
            <h1 className="text-[24px] sm:text-[28px] font-semibold tracking-[-0.02em] text-foreground">
              Done for today
            </h1>
          </div>
        )}

        {focusState.kind === "recovery" && (
          <div className="space-y-4">
            <h1 className="text-[24px] sm:text-[28px] font-semibold tracking-[-0.02em] leading-[1.18] text-foreground">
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
                className="min-h-[48px] rounded-[12px] px-6 text-[15px] font-medium bg-primary hover:bg-primary-hover text-primary-foreground active:scale-[0.98] whitespace-nowrap"
              >
                Set focus
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* ── 2. Precision Bezel Dial + Frosted Metric Tiles ── */}
      <div className="relative z-10 mt-6 pt-6 border-t border-foreground/[0.08] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-7">
          <div className="flex justify-center sm:justify-start shrink-0">
            <div className="relative w-[240px] aspect-[300/202]">
              <svg
                viewBox="0 0 300 202"
                className="w-full h-full overflow-visible"
                role="img"
                aria-label={`Progress: ${elapsedDays} of ${safeHorizon} days elapsed`}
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
                            ? "hsl(var(--foreground) / 0.56)"
                            : "hsl(var(--muted-foreground) / 0.22)"
                      }
                      strokeWidth={isActive ? "7.5" : "5.5"}
                      strokeLinecap="round"
                      style={
                        isActive
                          ? { filter: "drop-shadow(0 0 6px hsl(var(--primary) / 0.6))" }
                          : undefined
                      }
                    />
                  );
                })}

                <text
                  x={startLabelX.toFixed(1)}
                  y={startLabelY.toFixed(1)}
                  textAnchor="middle"
                  className="fill-muted-foreground font-mono text-[12px]"
                  aria-hidden="true"
                >
                  1
                </text>
                <text
                  x={endLabelX.toFixed(1)}
                  y={endLabelY.toFixed(1)}
                  textAnchor="middle"
                  className="fill-muted-foreground font-mono text-[12px]"
                  aria-hidden="true"
                >
                  {safeHorizon}
                </text>
              </svg>

              <div className="absolute inset-x-0 top-[56%] -translate-y-1/2 flex flex-col items-center text-center pointer-events-none px-5">
                <span className="text-[11px] font-medium text-muted-foreground whitespace-nowrap">
                  Projected finish
                </span>
                <span
                  className={cn(
                    "mt-1 font-mono font-semibold tracking-tight text-foreground leading-none tabular-nums whitespace-nowrap",
                    finishFontClass,
                  )}
                >
                  {projectedFinish}
                </span>
                <span
                  className={cn(
                    "mt-2 inline-flex items-center rounded-full border border-foreground/[0.10] bg-foreground/[0.06] dark:bg-foreground/[0.07] px-2.5 py-0.5 text-[11px] font-mono font-medium leading-tight whitespace-nowrap text-foreground",
                    !isPositiveDelta && "border-foreground/[0.22]",
                  )}
                >
                  {finishDeltaLabel}
                </span>
              </div>
            </div>
          </div>

          <div className="flex-1 min-w-0 grid grid-cols-2 sm:grid-cols-1 gap-3">
            <div className="rounded-[16px] border border-foreground/[0.11] bg-card/35 dark:bg-foreground/[0.05] shadow-[inset_0_1px_0_0_hsl(var(--card)/0.7)] dark:shadow-[inset_0_1px_0_0_hsl(var(--foreground)/0.12)] px-4 py-3.5">
              <div className="font-mono text-[22px] sm:text-[26px] font-semibold text-foreground tabular-nums leading-none">
                {elapsedDays}
                <span className="text-[13px] font-normal text-muted-foreground">
                  /{safeHorizon}
                </span>
              </div>
              <div className="text-[12px] text-muted-foreground mt-1.5">Days</div>
            </div>
            <div className="rounded-[16px] border border-foreground/[0.11] bg-card/35 dark:bg-foreground/[0.05] shadow-[inset_0_1px_0_0_hsl(var(--card)/0.7)] dark:shadow-[inset_0_1px_0_0_hsl(var(--foreground)/0.12)] px-4 py-3.5">
              <div className="font-mono text-[22px] sm:text-[26px] font-semibold text-foreground tabular-nums leading-none">
                {followThroughRate !== null ? `${followThroughRate}%` : "—"}
              </div>
              <div className="text-[12px] text-muted-foreground mt-1.5">Follow-through</div>
            </div>
          </div>
        </div>

        {/* Flex Days Well */}
        <div className="rounded-[16px] border border-foreground/[0.10] bg-foreground/[0.03] dark:bg-background/35 shadow-[inset_0_1px_0_0_hsl(var(--foreground)/0.08)] p-4">
          <div className="flex items-baseline justify-between gap-2 mb-1">
            <span className="text-[13px] font-medium text-foreground">Flex days</span>
            <span className="font-mono text-[12px] font-semibold text-foreground tabular-nums">
              {safeBufferRemaining}/{safeBufferTotal}
            </span>
          </div>
          {bufferSentence && (
            <p className="text-[13px] text-muted-foreground mb-3 leading-snug">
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
                    "h-5 rounded-[5px] overflow-hidden transition-colors duration-150",
                    safeBufferTotal <= 12 ? "flex-1 min-w-[10px]" : "w-3",
                    isRemaining
                      ? "bg-foreground/85 shadow-[inset_0_1px_0_0_hsl(var(--card)/0.35)]"
                      : "bg-foreground/[0.05] dark:bg-background/70 border border-foreground/[0.08]",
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

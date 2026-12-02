// src/components/onboarding/Stage3NorthStar.tsx
import React from "react";
import { Target, Compass, AlertTriangle, Check } from "lucide-react";
import { motion } from "framer-motion";
import { Keyboard } from "@capacitor/keyboard";
import { isCapacitorNative } from "@/services/otaUpdateService";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";
import { useSafeReducedMotion } from "@/lib/useSafeReducedMotion";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  PROVEN_BASELINES,
  classifyGoalDomain,
  detectMultipleObjectives,
  DOMAIN_LABELS,
} from "@/lib/goalDomain";

interface Stage3Props {
  goal: string;
  category: string;
  onChange: (goal: string, category: string) => void;
  onNext: () => void;
  onBack: () => void;
}

export function Stage3NorthStar({ goal, category, onChange, onNext, onBack }: Stage3Props) {
  const prefersReduced = useSafeReducedMotion();
  const charLimit = 80;
  const charsRemaining = charLimit - goal.length;
  const isOverLimit = charsRemaining < 0;
  const isMultiGoal = detectMultipleObjectives(goal);
  const detectedDomain = goal.trim() ? classifyGoalDomain(goal, category) : null;

  const handleTextChange = (nextText: string) => {
    const inferred = classifyGoalDomain(nextText);
    onChange(nextText, inferred);
  };

  const handleChipClick = (text: string, domain: string) => {
    triggerHaptic.medium();
    soundEngine.playConfirmation();
    onChange(text, domain);
  };

  return (
    <div className="flex-1 flex flex-col gap-4 min-w-0">
      <div className="space-y-1.5">
        <h2 className="text-xl sm:text-2xl font-bold text-foreground leading-snug text-balance">
          Define your 90-day focus.
        </h2>
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed text-pretty">
          One clear direction for the next 90 days.
        </p>
      </div>

      {/* Soft Elevated Goal Input Card */}
      <div className="relative rounded-[24px] bg-card p-4 shadow-tactile-md space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
            <Target className="size-3.5 text-kinetic" aria-hidden="true" /> Primary Focus
          </span>
          <div className="flex items-center gap-2">
            {detectedDomain && detectedDomain !== "general" && (
              <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-kinetic/10 text-kinetic-ink">
                {DOMAIN_LABELS[detectedDomain]}
              </span>
            )}
            <span
              className={cn(
                "font-mono text-[11px] tabular-nums font-semibold",
                charsRemaining < 0
                  ? "text-destructive"
                  : charsRemaining < 12
                    ? "text-warning"
                    : "text-muted-foreground",
              )}
            >
              {goal.length} / {charLimit}
            </span>
          </div>
        </div>

        <label htmlFor="north-star-goal-input" className="sr-only">
          Primary 90-day focus objective
        </label>
        <textarea
          id="north-star-goal-input"
          aria-label="Primary 90-day focus objective"
          aria-invalid={isOverLimit}
          aria-describedby={isOverLimit ? "goal-limit-error" : undefined}
          enterKeyHint="done"
          rows={2}
          value={goal}
          maxLength={charLimit + 10}
          onChange={(e) => handleTextChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (isCapacitorNative()) {
                Keyboard.hide().catch(() => {});
              }
              (e.target as HTMLTextAreaElement).blur();
            }
          }}
          placeholder="e.g. Study consistently for finals or Run a 5K..."
          className={cn(
            "w-full resize-none rounded-2xl border border-transparent bg-muted/45 p-3.5 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:bg-background focus:border-border/60 focus:outline-none focus:ring-2 focus:ring-cobalt/35 transition-[background-color,border-color,box-shadow] leading-relaxed",
            isOverLimit && "border-destructive focus:ring-destructive/30",
          )}
        />

        {isOverLimit && (
          <p id="goal-limit-error" role="alert" className="text-xs text-destructive">
            Keep your focus under {charLimit} characters ({Math.abs(charsRemaining)} over).
          </p>
        )}

        {/* Multi-goal warning */}
        {isMultiGoal && (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-start gap-2 rounded-2xl bg-warning/10 p-3 text-xs text-warning"
          >
            <AlertTriangle className="size-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="leading-snug text-[11px] text-pretty">
              Keep it to one objective. Multiple competing goals split focus and slow progress.
            </span>
          </motion.div>
        )}
      </div>

      {/* Tactile Quick Inspiration Baselines */}
      <div className="space-y-2">
        <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
          <Compass className="size-3.5 text-kinetic" aria-hidden="true" /> Or start from a broad baseline:
        </span>
        <div className="grid gap-2">
          {PROVEN_BASELINES.map((chip) => {
            const isSelected = goal === chip.text;
            return (
              <motion.button
                key={chip.text}
                type="button"
                aria-pressed={isSelected}
                whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                transition={TIS_SPRINGS.snap}
                onClick={() => handleChipClick(chip.text, chip.domain)}
                className={cn(
                  "text-left rounded-[20px] p-3 sm:p-3.5 min-h-[48px] text-xs transition-[background-color,box-shadow,transform] flex items-center justify-between gap-2.5 group cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/40",
                  isSelected
                    ? "bg-kinetic/[0.08] ring-1 ring-kinetic/40 text-foreground font-semibold shadow-tactile-selected"
                    : "bg-card text-foreground shadow-tactile-sm hover:bg-card/90",
                )}
              >
                <span className="text-foreground/90 group-hover:text-foreground transition-colors leading-snug flex-1 min-w-0 text-pretty text-xs">
                  {chip.text}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={cn(
                      "text-[10px] font-medium px-2.5 py-0.5 rounded-full",
                      isSelected
                        ? "bg-kinetic/15 text-kinetic-ink font-semibold"
                        : "text-muted-foreground bg-muted/60",
                    )}
                  >
                    {chip.label}
                  </span>
                  {isSelected && (
                    <span className="size-4 rounded-full bg-kinetic text-white flex items-center justify-center">
                      <Check className="size-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      <div className="flex gap-3 mt-auto pt-2">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          onClick={() => {
            triggerHaptic.light();
            soundEngine.playNavigation();
            onBack();
          }}
          className="min-h-[48px] px-5 rounded-2xl bg-muted/60 hover:bg-muted/85 text-foreground shadow-none"
        >
          Back
        </Button>
        <Button
          type="button"
          size="lg"
          disabled={!goal.trim() || isOverLimit}
          onClick={() => {
            triggerHaptic.heavy();
            soundEngine.playNavigation();
            onNext();
          }}
          className="flex-1 min-h-[48px] rounded-2xl text-sm font-semibold"
        >
          Lock Focus
        </Button>
      </div>
    </div>
  );
}

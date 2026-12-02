// src/components/onboarding/Stage4Scaffolding.tsx
import React, { useMemo, useState } from "react";
import { Check, Plus, Lock, Layers, X } from "lucide-react";
import { motion } from "framer-motion";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";
import { useSafeReducedMotion } from "@/lib/useSafeReducedMotion";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  classifyGoalDomain,
  DOMAIN_LABELS,
  getTailoredRoutines,
} from "@/lib/goalDomain";

interface Stage4Props {
  goal?: string;
  category?: string;
  selectedRoutines: string[];
  onChange: (routinesOrFn: string[] | ((prev: string[]) => string[])) => void;
  onNext: () => void;
  onBack: () => void;
}

const MAX_ROUTINES = 5;

export function Stage4Scaffolding({
  goal = "",
  category,
  selectedRoutines,
  onChange,
  onNext,
  onBack,
}: Stage4Props) {
  const prefersReduced = useSafeReducedMotion();
  const [customInput, setCustomInput] = useState("");
  const [showCustom, setShowCustom] = useState(false);
  const [badgeBump, setBadgeBump] = useState(false);

  const detectedDomain = useMemo(
    () => classifyGoalDomain(goal, category),
    [goal, category],
  );
  const tailoredPresets = useMemo(
    () => getTailoredRoutines(goal, category),
    [goal, category],
  );

  // Preserve custom routines added by user so they render alongside tailored presets
  const displayRoutines = useMemo(() => {
    const customSelected = selectedRoutines.filter((r) => !tailoredPresets.includes(r));
    return [...tailoredPresets, ...customSelected];
  }, [tailoredPresets, selectedRoutines]);

  const triggerBump = () => {
    setBadgeBump(true);
    setTimeout(() => setBadgeBump(false), 250);
  };

  const handleToggle = (routine: string) => {
    triggerBump();
    onChange((prev) => {
      const isSelected = prev.includes(routine);
      if (isSelected) {
        triggerHaptic.light();
        soundEngine.playTap();
        return prev.filter((r) => r !== routine);
      }
      if (prev.length >= MAX_ROUTINES) {
        triggerHaptic.error();
        soundEngine.playError();
        return prev;
      }
      triggerHaptic.medium();
      soundEngine.playConfirmation();
      return [...prev, routine];
    });
  };

  const handleAddCustom = () => {
    const trimmed = customInput.trim();
    if (!trimmed || selectedRoutines.length >= MAX_ROUTINES) return;
    if (selectedRoutines.includes(trimmed)) {
      setCustomInput("");
      setShowCustom(false);
      return;
    }
    triggerHaptic.medium();
    soundEngine.playConfirmation();
    triggerBump();
    onChange([...selectedRoutines, trimmed]);
    setCustomInput("");
    setShowCustom(false);
  };

  return (
    <div className="flex-1 flex flex-col gap-4 min-w-0">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl sm:text-2xl font-bold text-foreground leading-snug text-balance">
            Select supporting routines.
          </h2>
          {/* Spring-bumped counter pill */}
          <motion.div
            animate={prefersReduced ? undefined : { scale: badgeBump ? 1.1 : 1.0 }}
            transition={{ type: "spring", stiffness: 600, damping: 20 }}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-medium flex items-center gap-1.5 shrink-0 transition-colors",
              selectedRoutines.length === MAX_ROUTINES
                ? "bg-kinetic/12 text-kinetic-ink"
                : "bg-muted/75 text-muted-foreground",
            )}
          >
            {selectedRoutines.length === MAX_ROUTINES ? (
              <Lock className="size-3 text-kinetic" aria-hidden="true" />
            ) : (
              <Layers className="size-3 text-muted-foreground" aria-hidden="true" />
            )}
            <span>
              <span className="font-mono tabular-nums font-bold">
                {selectedRoutines.length}/{MAX_ROUTINES}
              </span>
            </span>
          </motion.div>
        </div>

        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed text-pretty">
          Up to 5 daily habits tailored for{" "}
          <span className="text-foreground font-medium">
            {detectedDomain !== "general" ? DOMAIN_LABELS[detectedDomain] : "your focus"}
          </span>
          .
        </p>
      </div>

      <div className="grid gap-2" role="group" aria-label="Supporting routines">
        {displayRoutines.map((routine) => {
          const isSelected = selectedRoutines.includes(routine);
          const isDisabled = !isSelected && selectedRoutines.length >= MAX_ROUTINES;

          return (
            <motion.button
              key={routine}
              type="button"
              disabled={isDisabled}
              aria-pressed={isSelected}
              whileTap={prefersReduced || isDisabled ? undefined : { scale: 0.98 }}
              transition={TIS_SPRINGS.snap}
              onClick={() => handleToggle(routine)}
              className={cn(
                "w-full min-h-[48px] flex items-center justify-between rounded-[20px] p-3 sm:p-3.5 text-left text-xs transition-[background-color,box-shadow,transform] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/40 disabled:opacity-45 disabled:cursor-not-allowed",
                isSelected
                  ? "bg-kinetic/[0.08] ring-1 ring-kinetic/40 text-foreground font-semibold shadow-tactile-selected"
                  : isDisabled
                    ? "bg-muted/30 text-muted-foreground/60"
                    : "bg-card text-foreground shadow-tactile-sm hover:bg-card/90",
              )}
            >
              <span className="pr-3 leading-snug text-xs text-pretty">{routine}</span>
              <div
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full transition-[background-color,color,transform]",
                  isSelected
                    ? "bg-kinetic text-white shadow-xs"
                    : isDisabled
                      ? "bg-muted/60 text-muted-foreground/50"
                      : "bg-muted/70 text-muted-foreground",
                )}
              >
                {isSelected && <Check className="size-3.5 stroke-[3]" />}
                {!isSelected && !isDisabled && <Plus className="size-3.5 stroke-[2.2]" />}
                {isDisabled && <Lock className="size-3" />}
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Custom routine add option or 5/5 cap note */}
      {selectedRoutines.length >= MAX_ROUTINES ? (
        <p role="status" className="text-xs text-muted-foreground text-center pt-0.5">
          5 routines selected, tap any item to swap.
        </p>
      ) : (
        <div className="pt-0.5">
          {!showCustom ? (
            <button
              type="button"
              onClick={() => setShowCustom(true)}
              className="w-full min-h-[48px] rounded-[20px] bg-muted/45 hover:bg-muted/70 px-4 text-xs text-muted-foreground hover:text-foreground flex items-center justify-center gap-2 font-medium transition-[background-color,color,transform] cursor-pointer active:scale-[0.98] motion-reduce:transform-none disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/35"
            >
              <Plus className="size-3.5 text-kinetic" aria-hidden="true" />
              <span>Define custom routine</span>
            </button>
          ) : (
            <div className="flex gap-2 items-center">
              <input
                id="custom-routine-input"
                aria-label="Custom routine title"
                autoFocus
                type="text"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddCustom();
                  } else if (e.key === "Escape") {
                    setCustomInput("");
                    setShowCustom(false);
                  }
                }}
                placeholder="e.g. 20-min vocal warm-up..."
                className="flex-1 h-12 rounded-2xl border border-transparent bg-muted/50 px-3.5 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:bg-card focus:border-border/60 focus:outline-none focus:ring-2 focus:ring-cobalt/35 transition-[background-color,border-color,box-shadow]"
              />
              <Button
                type="button"
                onClick={handleAddCustom}
                disabled={!customInput.trim()}
                className="h-12 px-5 rounded-2xl text-xs font-semibold"
              >
                Add
              </Button>
              <button
                type="button"
                aria-label="Cancel custom routine"
                onClick={() => {
                  setCustomInput("");
                  setShowCustom(false);
                }}
                className="size-11 shrink-0 rounded-2xl bg-muted/50 hover:bg-muted/80 text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/35"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}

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
          disabled={selectedRoutines.length === 0}
          onClick={() => {
            triggerHaptic.heavy();
            soundEngine.playNavigation();
            onNext();
          }}
          className="flex-1 min-h-[48px] rounded-2xl text-sm font-semibold"
        >
          Lock Routines (
          <span className="font-mono tabular-nums">
            {selectedRoutines.length}/{MAX_ROUTINES}
          </span>
          )
        </Button>
      </div>
    </div>
  );
}

// src/components/onboarding/Stage1BurnoutAudit.tsx
import React from "react";
import { motion } from "framer-motion";
import { RotateCcw, Brain, HelpCircle, CalendarX2, Check } from "lucide-react";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";
import { useSafeReducedMotion } from "@/lib/useSafeReducedMotion";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Stage1Props {
  selectedReasons: string[];
  onToggle: (reason: string) => void;
  onNext: () => void;
}

const FAILURE_CARDS = [
  {
    id: "streak_trap",
    title: "Streak Guilt Trap",
    description: "A single missed day reset the counter, killing momentum.",
    icon: RotateCcw,
  },
  {
    id: "cognitive_overload",
    title: "Cognitive Overload",
    description: "Attempting too many habits at once led to rapid burnout.",
    icon: Brain,
  },
  {
    id: "vague_ambition",
    title: "Vague Ambition",
    description: "Goals lacked concrete daily pace or measurable milestones.",
    icon: HelpCircle,
  },
  {
    id: "rigid_schedules",
    title: "Rigid Schedules",
    description: "Unplanned disruptions broke an inflexible routine.",
    icon: CalendarX2,
  },
];

export function Stage1BurnoutAudit({ selectedReasons, onToggle, onNext }: Stage1Props) {
  const prefersReduced = useSafeReducedMotion();

  const handleCardClick = (id: string) => {
    triggerHaptic.medium();
    soundEngine.playConfirmation();
    onToggle(id);
  };

  const handleContinue = () => {
    if (selectedReasons.length === 0) return;
    triggerHaptic.heavy();
    soundEngine.playNavigation();
    onNext();
  };

  return (
    <div className="flex-1 flex flex-col gap-5 min-w-0">
      <div className="space-y-1.5 min-w-0">
        <h2 className="text-xl sm:text-2xl font-bold text-foreground leading-snug text-balance">
          What broke your consistency?
        </h2>
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed text-pretty">
          Select all obstacles you encountered in past attempts.
        </p>
      </div>

      <div className="space-y-2.5 min-w-0" role="group" aria-label="Obstacles preventing consistency">
        {FAILURE_CARDS.map((card) => {
          const isSelected = selectedReasons.includes(card.id);
          const Icon = card.icon;

          return (
            <motion.div
              key={card.id}
              role="checkbox"
              aria-checked={isSelected}
              tabIndex={0}
              onClick={() => handleCardClick(card.id)}
              onKeyDown={(e) => {
                if (e.key === " " || e.key === "Enter") {
                  e.preventDefault();
                  handleCardClick(card.id);
                }
              }}
              whileTap={prefersReduced ? undefined : { scale: 0.975 }}
              transition={TIS_SPRINGS.snap}
              className={cn(
                "relative cursor-pointer rounded-[22px] p-4 transition-[background-color,box-shadow,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/40 select-none",
                isSelected
                  ? "bg-kinetic/[0.08] ring-1 ring-kinetic/40 shadow-tactile-selected"
                  : "bg-card shadow-tactile-sm hover:bg-card/95",
              )}
            >
              <div className="flex items-center gap-3.5">
                <div
                  className={cn(
                    "size-10 rounded-2xl flex items-center justify-center shrink-0 transition-colors",
                    isSelected
                      ? "bg-kinetic/15 text-kinetic-ink"
                      : "bg-muted/60 text-muted-foreground",
                  )}
                  aria-hidden="true"
                >
                  <Icon className="size-5 stroke-[1.9]" />
                </div>

                <div className="space-y-0.5 flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2.5">
                    <h3
                      className={cn(
                        "text-sm sm:text-base font-semibold leading-tight",
                        isSelected ? "text-foreground" : "text-foreground/90",
                      )}
                    >
                      {card.title}
                    </h3>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-5 rounded-full flex items-center justify-center shrink-0 transition-[background-color,border-color,transform]",
                        isSelected
                          ? "bg-kinetic text-white shadow-xs scale-100"
                          : "bg-muted/80 border border-border/60 scale-95",
                      )}
                    >
                      {isSelected && <Check className="size-3 stroke-[3]" />}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed text-pretty">
                    {card.description}
                  </p>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="mt-auto pt-2">
        <Button
          type="button"
          size="lg"
          disabled={selectedReasons.length === 0}
          onClick={handleContinue}
          className="w-full min-h-[50px] rounded-2xl text-sm font-semibold"
        >
          Continue
        </Button>
      </div>
    </div>
  );
}

// src/components/onboarding/OnboardingProgress.tsx
import React from "react";
import { motion } from "framer-motion";
import { useSafeReducedMotion } from "@/lib/useSafeReducedMotion";

interface OnboardingProgressProps {
  currentStep: number; // 1 to 6
  totalSteps?: number; // 6
}

export function OnboardingProgress({ currentStep, totalSteps = 6 }: OnboardingProgressProps) {
  const prefersReduced = useSafeReducedMotion();

  return (
    <div
      className="w-full select-none py-1.5"
      role="progressbar"
      aria-valuenow={currentStep}
      aria-valuemin={1}
      aria-valuemax={totalSteps}
      aria-label={`Onboarding progress step ${currentStep} of ${totalSteps}`}
    >
      <div className="flex gap-2 h-2 w-full">
        {Array.from({ length: totalSteps }).map((_, index) => {
          const stepNumber = index + 1;
          const isCompleted = stepNumber < currentStep;
          const isCurrent = stepNumber === currentStep;

          return (
            <div
              key={stepNumber}
              className="relative flex-1 h-full rounded-full bg-muted overflow-hidden"
            >
              {isCompleted && <div className="h-full w-full bg-primary rounded-full" />}
              {isCurrent && (
                <motion.div
                  className="h-full w-full origin-left bg-primary rounded-full"
                  initial={prefersReduced ? { scaleX: 1 } : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={prefersReduced ? { duration: 0.01 } : { duration: 0.35, ease: "easeOut" }}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

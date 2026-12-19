// src/components/onboarding/PostActionInterstitial.tsx
import React from "react";
import { motion } from "framer-motion";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";
import { getDomainInterstitialFact } from "@/lib/goalDomain";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { parseFailureReasons } from "@/lib/onboardingPreferences";
import { useSafeReducedMotion } from "@/lib/useSafeReducedMotion";
import { Button } from "@/components/ui/button";

interface ObstacleFact {
  stat: string;
  headline: string;
  detail: string;
}

const OBSTACLE_FACTS: Record<string, ObstacleFact> = {
  streak_trap: {
    stat: "Flexible recovery beats brittle streaks",
    headline: "One off-day shouldn't erase weeks of work.",
    detail:
      "A ±10% buffer absorbs up to 9 disruptions across 90 days, keeping your cumulative momentum intact.",
  },
  cognitive_overload: {
    stat: "Small, bounded daily lists reduce overwhelm",
    headline: "Narrow focus beats giant to-do lists.",
    detail:
      "By capping you at one primary focus and up to five light routines, starting each morning stays effortless.",
  },
  vague_ambition: {
    stat: "A single 90-day target clarifies every morning",
    headline: "Clarity turns intention into daily pace.",
    detail:
      "Next, you will pick a single target so every completed step shows visible headway instead of guesswork.",
  },
  rigid_schedules: {
    stat: "Flexible recovery windows outperform strict daily rules",
    headline: "Real life shifts. Your system shifts with it.",
    detail:
      "Instead of punishing an unexpected week with a zero reset, your pace adapts cleanly inside your margin.",
  },
};

export interface PostActionInterstitialProps {
  variant: "obstacle" | "goal";
  failureReason?: string | null;
  goal?: string;
  goalCategory?: string;
  onContinue: () => void;
  onBack: () => void;
}

export function PostActionInterstitial({
  variant,
  failureReason,
  goal = "",
  goalCategory,
  onContinue,
  onBack,
}: PostActionInterstitialProps) {
  const prefersReduced = useSafeReducedMotion();
  const selectedReasons = parseFailureReasons(failureReason);
  const obstacleCopy: ObstacleFact =
    selectedReasons.length > 1
      ? {
          stat: `${selectedReasons.length} consistency hurdles identified`,
          headline: "Real life doesn't break on just one edge.",
          detail:
            "Kinetic pairs 1 clear focus and up to 5 light routines with a ±10% buffer (9 flex days over 90 days) so disruptions never reset your progress.",
        }
      : OBSTACLE_FACTS[selectedReasons[0] || "streak_trap"] ?? OBSTACLE_FACTS.streak_trap;
  const domainCopy = getDomainInterstitialFact(goal, goalCategory);

  const badgeText = variant === "obstacle" ? obstacleCopy.stat : domainCopy.badge;
  const headlineText =
    variant === "obstacle" ? obstacleCopy.headline : domainCopy.headline;
  const detailText =
    variant === "obstacle" ? obstacleCopy.detail : domainCopy.detail;
  const ctaLabel =
    variant === "obstacle" ? "Continue" : "Choose Supporting Routines";

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={prefersReduced ? { duration: 0.01 } : TIS_SPRINGS.settle}
      className="flex-1 flex flex-col justify-between gap-4 py-2 px-1 text-center"
    >
      {/* Top breathing zone: quiet minimal kinetic visual */}
      <div className="flex-1 flex flex-col items-center justify-center space-y-6 max-w-md mx-auto">
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={
            prefersReduced ? { duration: 0.01 } : { duration: 0.35, ease: [0.16, 1, 0.3, 1] }
          }
          className="isolate w-full max-w-[250px] rounded-[20px] border border-border bg-card p-4"
          aria-hidden="true"
        >
          <svg width={240} height={84} viewBox="0 0 240 84" className="w-full h-auto aspect-[240/84] overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id="interstitialCone" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="hsl(var(--kinetic-emerald))" stopOpacity="0.04" />
                <stop offset="100%" stopColor="hsl(var(--kinetic-emerald))" stopOpacity="0.22" />
              </linearGradient>
            </defs>
            {variant === "obstacle" ? (
              <>
                <polygon
                  points="16,66 224,12 224,42 16,66"
                  fill="url(#interstitialCone)"
                />
                <motion.path
                  d="M 16 66 Q 92 52 128 54 T 224 24"
                  fill="none"
                  stroke="hsl(var(--kinetic-emerald))"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  initial={prefersReduced ? { pathLength: 1 } : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={
                    prefersReduced ? { duration: 0.01 } : { duration: 0.75, ease: [0.16, 1, 0.3, 1] }
                  }
                />
                <circle cx="128" cy="54" r="3.5" fill="hsl(var(--kinetic-emerald))" opacity="0.55" />
                <circle cx="224" cy="24" r="4.5" fill="hsl(var(--kinetic-emerald))" />
              </>
            ) : (
              <>
                <line
                  x1="16"
                  y1="66"
                  x2="224"
                  y2="66"
                  stroke="currentColor"
                  strokeOpacity="0.14"
                  strokeDasharray="3 4"
                />
                <motion.path
                  d="M 16 64 C 80 60 140 42 224 16"
                  fill="none"
                  stroke="hsl(var(--kinetic-emerald))"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  initial={prefersReduced ? { pathLength: 1 } : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={
                    prefersReduced ? { duration: 0.01 } : { duration: 0.75, ease: [0.16, 1, 0.3, 1] }
                  }
                />
                <circle cx="16" cy="64" r="3.5" fill="hsl(var(--kinetic-emerald))" opacity="0.5" />
                <circle cx="224" cy="16" r="4.5" fill="hsl(var(--kinetic-emerald))" />
              </>
            )}
          </svg>
        </motion.div>

        <div className="space-y-3 text-left">
          <span
            role="status"
            className="inline-block text-[13px] font-semibold text-kinetic-ink px-3.5 py-1 rounded-[12px] bg-primary/10"
          >
            {badgeText}
          </span>

          {variant === "goal" && goal.trim() && (
            <p className="text-[13px] text-muted-foreground font-medium truncate max-w-xs pl-[0.44em] hanging-quote">
              &ldquo;{goal.trim()}&rdquo;
            </p>
          )}

          <h2 className="text-2xl sm:text-3xl font-bold text-foreground leading-snug text-balance">
            {headlineText}
          </h2>

          <p className="text-sm text-muted-foreground leading-relaxed text-pretty max-w-sm">
            {detailText}
          </p>
        </div>
      </div>

      {/* Bottom action controls */}
      <div className="flex gap-3 pt-6">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          onClick={() => {
            triggerHaptic.light();
            soundEngine.playNavigation();
            onBack();
          }}
          className="min-h-[48px] px-5 rounded-[12px]"
        >
          Back
        </Button>
        <Button
          type="button"
          size="lg"
          onClick={() => {
            triggerHaptic.medium();
            soundEngine.playConfirmation();
            onContinue();
          }}
          className="flex-1 min-h-[48px] rounded-2xl text-sm font-semibold"
        >
          {ctaLabel}
        </Button>
      </div>
    </motion.div>
  );
}

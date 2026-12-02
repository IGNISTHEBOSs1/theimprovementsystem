// src/components/onboarding/Stage7SovereignPact.tsx
import React, { useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, FileText, PenLine } from "lucide-react";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";
import { Keyboard } from "@capacitor/keyboard";
import { isCapacitorNative } from "@/services/otaUpdateService";
import { OnboardingState } from "./types";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { useSafeReducedMotion } from "@/lib/useSafeReducedMotion";
import { Button } from "@/components/ui/button";

interface Stage7Props {
  state: OnboardingState;
  onCommit: (signatureName: string) => Promise<void> | void;
  onBack: () => void;
}

export function Stage7SovereignPact({ state, onCommit, onBack }: Stage7Props) {
  const prefersReduced = useSafeReducedMotion();
  const [signatureName, setSignatureName] = useState(state.signatureName || "");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const trimmedName = signatureName.trim();
  const isSigned = trimmedName.length >= 2;
  const formattedDate = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const handleConfirm = async () => {
    if (!isSigned || isSubmitting) return;
    if (isCapacitorNative()) {
      Keyboard.hide().catch(() => {});
    }
    setIsSubmitting(true);
    triggerHaptic.success();
    soundEngine.playLockIn();
    soundEngine.playSuccess();
    try {
      await onCommit(trimmedName);
    } catch (err) {
      console.error("Commit error in Stage7:", err);
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col gap-4 min-w-0">
      <div className="space-y-1.5 text-center">
        <h2 className="text-xl sm:text-2xl font-bold text-foreground leading-snug text-balance">
          Review &amp; Sign
        </h2>
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-sm mx-auto text-pretty">
          Read through your 90-day commitment and sign below to begin.
        </p>
      </div>

      {/* Personal Agreement Document Card */}
      <div className="rounded-[28px] bg-card overflow-hidden shadow-tactile-lg">
        {/* Document Masthead */}
        <div className="px-5 py-3.5 bg-muted/30 border-b border-border/50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="size-4 text-kinetic-ink shrink-0" aria-hidden="true" />
            <span className="font-serif text-sm font-semibold text-foreground truncate">
              Personal Focus Agreement
            </span>
          </div>
          <span className="text-[11px] font-mono text-muted-foreground tabular-nums shrink-0">
            {formattedDate}
          </span>
        </div>

        {/* Document Clauses */}
        <div className="p-5 space-y-3.5 text-xs">
          <p className="text-muted-foreground leading-relaxed text-pretty">
            I,{" "}
            <span className="font-semibold text-foreground underline decoration-border underline-offset-4">
              {trimmedName || "________________"}
            </span>
            , commit to following this 90-day plan in{" "}
            <span className="font-medium text-foreground">
              {state.country} ({state.utcOffset})
            </span>
            :
          </p>

          <div className="space-y-3 pt-2 border-t border-border/45">
            <div className="space-y-0.5">
              <span className="text-xs font-medium text-muted-foreground">
                1. Primary Focus (90 Days)
              </span>
              <p className="text-foreground font-semibold text-xs sm:text-sm leading-snug text-pretty">
                {state.primaryGoal}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                2. Daily Supporting Routines
              </span>
              <ul className="text-foreground/90 list-disc list-inside space-y-0.5 text-xs">
                {state.supportingRoutines.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>

            <div className="pt-2 border-t border-border/45">
              <div className="space-y-0.5">
                <span className="text-xs font-medium text-muted-foreground block">
                  3. Recovery Margin
                </span>
                <span className="text-kinetic-ink font-semibold text-xs block tabular-nums">
                  9 Flex Days (±10% over 90 days)
                </span>
              </div>
            </div>
          </div>

          {/* Signature Block Inside Document */}
          <div className="pt-3 border-t border-border/50 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="onboarding-signature-input"
                className="text-xs font-semibold text-foreground flex items-center gap-1.5"
              >
                <PenLine className="size-3.5 text-kinetic-ink" aria-hidden="true" />
                <span>Sign your name</span>
              </label>
              {isSigned && (
                <motion.span
                  initial={prefersReduced ? false : { opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={prefersReduced ? { duration: 0.01 } : TIS_SPRINGS.snap}
                  className="inline-flex items-center gap-1 rounded-full bg-kinetic/10 px-2.5 py-0.5 text-[11px] font-semibold text-kinetic-ink"
                >
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  Signed
                </motion.span>
              )}
            </div>

            <input
              id="onboarding-signature-input"
              type="text"
              enterKeyHint="done"
              autoComplete="name"
              maxLength={40}
              value={signatureName}
              disabled={isSubmitting}
              aria-describedby={signatureName.trim().length === 1 ? "signature-hint" : undefined}
              onChange={(e) => {
                const val = e.target.value;
                const prevSigned = trimmedName.length >= 2;
                const nextSigned = val.trim().length >= 2;
                if (!prevSigned && nextSigned) {
                  triggerHaptic.light();
                  soundEngine.playConfirmation();
                }
                setSignatureName(val);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && isSigned && !isSubmitting) {
                  e.preventDefault();
                  void handleConfirm();
                }
              }}
              placeholder="Type your full name…"
              className="w-full h-12 rounded-2xl border border-transparent bg-muted/50 px-4 text-sm text-foreground placeholder:text-muted-foreground focus:bg-background focus:border-border/60 focus:outline-none focus:ring-2 focus:ring-cobalt/35 transition-[background-color,border-color,box-shadow]"
            />

            {signatureName.trim().length === 1 && (
              <p id="signature-hint" className="text-[11px] text-muted-foreground">
                Enter at least 2 characters to sign.
              </p>
            )}

            {/* Formal Signature Line Preview */}
            <div className="pt-2 space-y-1.5">
              <div className="border-b border-foreground/30 pb-1 min-h-[34px] flex items-end justify-between gap-2">
                <div className="flex items-baseline gap-2 min-w-0">
                  <span className="font-serif italic text-sm text-muted-foreground/70 select-none shrink-0">
                    X
                  </span>
                  {trimmedName ? (
                    <motion.span
                      key={trimmedName.length === 1 ? "sig-start" : "sig-live"}
                      initial={prefersReduced ? false : { opacity: 0.5, y: 2 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="font-serif italic text-xl tracking-wide text-foreground truncate"
                    >
                      {trimmedName}
                    </motion.span>
                  ) : (
                    <span className="text-xs italic text-muted-foreground/55">
                      Signature appears here
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-mono text-muted-foreground tabular-nums shrink-0">
                  {formattedDate}
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                <span>Participant Signature</span>
                <span>90-Day Horizon</span>
              </div>
            </div>
          </div>
        </div>

        {/* Non-Legal / Plain-Truth Disclosure */}
        <div className="px-5 py-3 bg-muted/25 border-t border-border/45 text-center">
          <p className="text-[11px] text-muted-foreground leading-snug text-pretty">
            Personal focus plan only, not a binding contract. Includes a zero-card 14-day Pro preview
            (90-day horizon, Mentor rebalance &amp; Pause Mode); Free tier keeps 1 Focus + 5 Routines
            on a 30-day cycle (3 flex days).
          </p>
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="flex gap-3 mt-auto pt-2">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          disabled={isSubmitting}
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
          loading={isSubmitting}
          disabled={!isSigned || isSubmitting}
          onClick={() => void handleConfirm()}
          className="flex-1 min-h-[48px] rounded-2xl text-sm font-semibold"
        >
          {isSubmitting ? "Saving Setup…" : "Sign & Continue"}
        </Button>
      </div>
    </div>
  );
}

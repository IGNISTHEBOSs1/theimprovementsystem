// src/components/onboarding/OnboardingFlow.tsx
import React, { useState, useEffect, useLayoutEffect } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { StatusBar, Style } from "@capacitor/status-bar";
import { isCapacitorNative } from "@/services/otaUpdateService";
import { OnboardingProgress } from "./OnboardingProgress";
import { Stage1BurnoutAudit } from "./Stage1BurnoutAudit";
import { Stage2GeographicAnchor } from "./Stage2GeographicAnchor";
import { Stage3NorthStar } from "./Stage3NorthStar";
import { Stage4Scaffolding } from "./Stage4Scaffolding";
import { Stage6AlgorithmicCalibration } from "./Stage6AlgorithmicCalibration";
import { Stage7SovereignPact } from "./Stage7SovereignPact";
import { PostActionInterstitial } from "./PostActionInterstitial";
import { OnboardingState } from "./types";
import { classifyGoalDomain, getTailoredRoutines } from "@/lib/goalDomain";
import { pageTransitionVariants } from "@/lib/motion-tokens";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";
import { applyTheme, useThemeContext } from "@/providers/ThemeProvider";
import { useAndroidBackNavigation } from "@/hooks/useAndroidBackNavigation";
import { parseFailureReasons, serializeFailureReasons } from "@/lib/onboardingPreferences";

interface OnboardingFlowProps {
  onComplete: (state: OnboardingState) => Promise<void> | void;
}

export function OnboardingFlow({ onComplete }: OnboardingFlowProps) {
  const navigate = useNavigate();
  useAndroidBackNavigation();
  const { theme, resolvedMode } = useThemeContext();
  const queryStep = typeof window !== "undefined"
    ? parseInt(new URLSearchParams(window.location.search).get("step") || "1", 10)
    : 1;
  const initialStep = !isNaN(queryStep) && queryStep >= 1 && queryStep <= 6 ? queryStep : 1;
  const [step, setStep] = useState(initialStep);
  const [interstitial, setInterstitial] = useState<"obstacle" | "goal" | null>(null);
  const [direction, setDirection] = useState(1);

  // Force light mode exclusively throughout onboarding, restoring user's theme on exit
  useLayoutEffect(() => {
    applyTheme(theme, "light");
    return () => {
      applyTheme(theme, resolvedMode);
    };
  }, [theme, resolvedMode]);

  // Keep native status bar in light mode during onboarding
  useEffect(() => {
    if (!isCapacitorNative()) return;
    try {
      StatusBar.setStyle({ style: Style.Light }).catch(() => {});
    } catch {
      // Graceful fallback
    }
  }, []);

  const [state, setState] = useState<OnboardingState>(() => {
    try {
      const saved = localStorage.getItem("kinetic_pending_onboarding");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object") {
          return {
            failureReason: parsed.failureReason ?? null,
            country: parsed.country ?? "United States (Eastern)",
            countryCode: parsed.countryCode ?? "US",
            timezone: parsed.timezone ?? "America/New_York",
            utcOffset: parsed.utcOffset ?? "UTC-5",
            coordinates: parsed.coordinates ?? [40.71, -74.0],
            primaryGoal: parsed.primaryGoal ?? "",
            goalCategory: parsed.goalCategory ?? "engineering",
            supportingRoutines: Array.isArray(parsed.supportingRoutines)
              ? parsed.supportingRoutines
              : [],
            timeWindow: parsed.timeWindow ?? "dawn",
            contextualTrigger: parsed.contextualTrigger ?? "",
            signatureName: parsed.signatureName ?? "",
            horizonDays: parsed.horizonDays ?? 90,
            bufferDays: parsed.bufferDays ?? 9,
          };
        }
      }
    } catch {
      // Fallback to defaults
    }

    // Auto-detect timezone
    let detectedTz = "America/New_York";
    let detectedCountry = "United States (Eastern)";
    let detectedOffset = "UTC-5";
    let detectedCoords: [number, number] = [40.71, -74.0];

    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz) {
        detectedTz = tz;
        if (tz.includes("Kolkata") || tz.includes("Calcutta")) {
          detectedCountry = "India";
          detectedOffset = "UTC+5:30";
          detectedCoords = [28.61, 77.2];
        } else if (tz.includes("London")) {
          detectedCountry = "United Kingdom";
          detectedOffset = "UTC+0";
          detectedCoords = [51.5, -0.12];
        } else if (tz.includes("Berlin") || tz.includes("Paris") || tz.includes("Rome")) {
          detectedCountry = "Europe";
          detectedOffset = "UTC+1";
          detectedCoords = [48.85, 2.35];
        } else if (tz.includes("Tokyo")) {
          detectedCountry = "Japan";
          detectedOffset = "UTC+9";
          detectedCoords = [35.67, 139.65];
        } else if (tz.includes("Singapore")) {
          detectedCountry = "Singapore";
          detectedOffset = "UTC+8";
          detectedCoords = [1.35, 103.81];
        } else if (tz.includes("Los_Angeles")) {
          detectedCountry = "United States (Pacific)";
          detectedOffset = "UTC-8";
          detectedCoords = [34.05, -118.24];
        }
      }
    } catch {
      // Fallback
    }

    return {
      failureReason: initialStep > 1 ? "streak_trap" : null,
      country: detectedCountry,
      countryCode: "US",
      timezone: detectedTz,
      utcOffset: detectedOffset,
      coordinates: detectedCoords,
      primaryGoal: initialStep >= 4 ? "Ship production MVP and secure first 100 paying customers" : "",
      goalCategory: "engineering",
      supportingRoutines: initialStep >= 5
        ? [
            "90-minute uninterrupted deep work execution block",
            "Daily production code push or architectural review",
          ]
        : [],
      timeWindow: "dawn",
      contextualTrigger: "",
      signatureName: "",
      horizonDays: 90,
      bufferDays: 9,
    };
  });

  const nextStep = () => {
    triggerHaptic.light();
    soundEngine.playNavigation();
    setDirection(1);
    setInterstitial(null);
    setStep((prev) => Math.min(6, prev + 1));
  };

  const prevStep = () => {
    triggerHaptic.light();
    soundEngine.playNavigation();
    setDirection(-1);
    if (interstitial !== null) {
      setInterstitial(null);
      return;
    }
    setStep((prev) => Math.max(1, prev - 1));
  };

  const handleBack = () => {
    triggerHaptic.light();
    soundEngine.playNavigation();
    if (interstitial !== null) {
      setDirection(-1);
      setInterstitial(null);
      return;
    }
    if (step > 1) {
      setDirection(-1);
      setStep((prev) => Math.max(1, prev - 1));
    } else {
      if (window.history.length > 1) {
        navigate(-1);
      } else {
        navigate("/auth", { replace: true });
      }
    }
  };

  // Stage 6 Calibration completes -> Advance directly to Stage 7 Sovereign Pact
  const handleStage6Complete = () => {
    triggerHaptic.medium();
    soundEngine.playConfirmation();
    nextStep();
  };

  const isFullScreenCalibration = step === 5 && interstitial === null;
  const canGoBack = step > 1 || interstitial !== null;

  return (
    <div className="w-full max-w-full min-w-0 mx-auto flex-1 flex flex-col space-y-3">
      {/* 1. Top: Discrete 6-Segment Progress */}
      <OnboardingProgress currentStep={step} totalSteps={6} />

      {/* 2. Just below progress: Naked Back Arrow (unmounted on Step 1 when inactive) */}
      {canGoBack && (
        <div className="flex items-center justify-start">
          <button
            type="button"
            data-onboarding-back="true"
            onClick={handleBack}
            className="inline-flex items-center justify-center -ml-2 min-h-[44px] min-w-[44px] p-2 text-muted-foreground hover:text-foreground transition-[color,transform] duration-150 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cobalt/35 rounded-xl"
            aria-label="Previous step"
            title="Previous step"
          >
            <ArrowLeft className="h-5 w-5 stroke-[2]" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="relative overflow-hidden min-w-0 flex-1 flex flex-col p-0.5">
        {/* Standard Onboarding Stages 1-7 + Post-Action Fact Interstitials */}
        <AnimatePresence initial={false} custom={direction} mode="wait">
          <motion.div
            key={interstitial ? `interstitial-${interstitial}` : `step-${step}`}
            custom={direction}
            variants={pageTransitionVariants}
            initial={false}
            animate="center"
            exit="exit"
            className="w-full min-w-0 flex-1 flex flex-col"
          >
            {step === 1 && !interstitial && (
              <Stage1BurnoutAudit
                selectedReasons={parseFailureReasons(state.failureReason)}
                onToggle={(reason) =>
                  setState((s) => {
                    const current = parseFailureReasons(s.failureReason);
                    const next = current.includes(reason)
                      ? current.filter((item) => item !== reason)
                      : [...current, reason];
                    return { ...s, failureReason: serializeFailureReasons(next) };
                  })
                }
                onNext={() => {
                  triggerHaptic.medium();
                  soundEngine.playConfirmation();
                  setDirection(1);
                  setInterstitial("obstacle");
                }}
              />
            )}

            {interstitial === "obstacle" && (
              <PostActionInterstitial
                variant="obstacle"
                failureReason={state.failureReason}
                onContinue={() => {
                  setDirection(1);
                  setInterstitial(null);
                  setStep(2);
                }}
                onBack={handleBack}
              />
            )}

            {step === 2 && !interstitial && (
              <Stage2GeographicAnchor
                country={state.country}
                countryCode={state.countryCode}
                timezone={state.timezone}
                coordinates={state.coordinates}
                onChange={(geo) => setState((s) => ({ ...s, ...geo }))}
                onNext={nextStep}
                onBack={prevStep}
              />
            )}

            {step === 3 && !interstitial && (
              <Stage3NorthStar
                goal={state.primaryGoal}
                category={state.goalCategory}
                onChange={(primaryGoal, goalCategory) =>
                  setState((s) => {
                    const prevDomain = classifyGoalDomain(s.primaryGoal, s.goalCategory);
                    const nextDomain = classifyGoalDomain(primaryGoal, goalCategory);
                    let nextRoutines = s.supportingRoutines;
                    if (prevDomain !== nextDomain && s.supportingRoutines.length > 0) {
                      const prevPresets = getTailoredRoutines(s.primaryGoal, s.goalCategory);
                      nextRoutines = s.supportingRoutines.filter((r) => !prevPresets.includes(r));
                    }
                    return {
                      ...s,
                      primaryGoal,
                      goalCategory: goalCategory as OnboardingState["goalCategory"],
                      supportingRoutines: nextRoutines,
                    };
                  })
                }
                onNext={() => {
                  triggerHaptic.medium();
                  soundEngine.playConfirmation();
                  setDirection(1);
                  setInterstitial("goal");
                }}
                onBack={prevStep}
              />
            )}

            {interstitial === "goal" && (
              <PostActionInterstitial
                variant="goal"
                goal={state.primaryGoal}
                goalCategory={state.goalCategory}
                onContinue={() => {
                  setDirection(1);
                  setInterstitial(null);
                  setStep(4);
                }}
                onBack={handleBack}
              />
            )}

            {step === 4 && !interstitial && (
              <Stage4Scaffolding
                goal={state.primaryGoal}
                category={state.goalCategory}
                selectedRoutines={state.supportingRoutines}
                onChange={(routinesOrFn) =>
                  setState((s) => ({
                    ...s,
                    supportingRoutines:
                      typeof routinesOrFn === "function"
                        ? routinesOrFn(s.supportingRoutines)
                        : routinesOrFn,
                  }))
                }
                onNext={nextStep}
                onBack={prevStep}
              />
            )}

            {step === 5 && (
              <Stage6AlgorithmicCalibration
                state={state}
                onComplete={handleStage6Complete}
              />
            )}

            {step === 6 && (
              <Stage7SovereignPact
                state={state}
                onCommit={async (signatureName) => {
                  const finalized: OnboardingState = {
                    ...state,
                    signatureName,
                  };
                  setState(finalized);
                  await onComplete(finalized);
                }}
                onBack={prevStep}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

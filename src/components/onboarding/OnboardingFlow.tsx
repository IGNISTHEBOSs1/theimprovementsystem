// src/components/onboarding/OnboardingFlow.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  LogIn,
  Plus,
  Repeat,
  Search,
  X,
} from "lucide-react";
import { StatusBar, Style } from "@capacitor/status-bar";
import { Keyboard } from "@capacitor/keyboard";
import { isCapacitorNative } from "@/services/otaUpdateService";
import { SystemLogo } from "@/components/branding/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  MagneticSlider,
  type MagneticSliderOption,
} from "@/components/ui/magnetic-slider";
import { CadenceSlider, formatCadenceSummary } from "@/components/quests/CadenceSlider";
import type { CadencePreset } from "@/hooks/useDashboardData";
import { OnboardingState } from "./types";
import { WORLD_COUNTRIES, type CountryEntry } from "./countriesData";
import {
  formatTimezoneCity,
  formatUtcOffsetForTimezone,
  resolveTimezoneLocation,
} from "@/lib/timezoneLookup";
import {
  classifyGoalDomain,
  detectMultipleObjectives,
  getFocusSuggestionsForGoal,
  getTailoredRoutines,
} from "@/lib/goalDomain";
import {
  FREE_FLEX_DAYS,
  FREE_HORIZON_DAYS,
  PRO_FLEX_DAYS,
  PRO_HORIZON_DAYS,
} from "@/services/monetizationService";
import { MAX_ROUTINE_SLOTS } from "@/hooks/useDashboardData";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";
import { useThemeContext } from "@/providers/ThemeProvider";
import { useAndroidBackNavigation } from "@/hooks/useAndroidBackNavigation";
import { useSafeReducedMotion } from "@/lib/useSafeReducedMotion";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { cn } from "@/lib/utils";

interface OnboardingFlowProps {
  onComplete: (state: OnboardingState) => Promise<void> | void;
  isAuthenticated?: boolean;
}

const GOAL_CHAR_LIMIT = 80;
const FOCUS_CHAR_LIMIT = 100;

const QUICK_CHIPS = [
  { text: "Run a 5K", domain: "athletics" },
  { text: "Pass an exam", domain: "academics" },
  { text: "Ship a project", domain: "engineering" },
  { text: "Read 12 books", domain: "intellectual" },
] as const;

const HORIZON_OPTIONS = [
  {
    days: FREE_HORIZON_DAYS,
    flexDays: FREE_FLEX_DAYS,
    label: `${FREE_HORIZON_DAYS} days`,
    detail: `${FREE_FLEX_DAYS} flex · Free`,
  },
  {
    days: PRO_HORIZON_DAYS,
    flexDays: PRO_FLEX_DAYS,
    label: `${PRO_HORIZON_DAYS} days`,
    detail: `${PRO_FLEX_DAYS} flex · Preview`,
  },
] as const;

type RoutineSliderCadence = "Daily" | "Weekdays" | "ThreePerWeek" | "Weekends";

const ROUTINE_CADENCE_OPTIONS: readonly MagneticSliderOption<RoutineSliderCadence>[] = [
  { value: "Daily", label: "Daily", readout: "Every day" },
  { value: "Weekdays", label: "Mon–Fri", readout: "Mon–Fri" },
  { value: "ThreePerWeek", label: "3× / wk", readout: "Mon, Wed, Fri" },
  { value: "Weekends", label: "Wknd", readout: "Sat & Sun" },
];

function cadenceToDays(cadence: RoutineSliderCadence): number[] {
  switch (cadence) {
    case "Daily":
      return [0, 1, 2, 3, 4, 5, 6];
    case "Weekdays":
      return [1, 2, 3, 4, 5];
    case "ThreePerWeek":
      return [1, 3, 5];
    case "Weekends":
      return [0, 6];
  }
}

function resolveRecurrenceDaysForFocus(
  cadence: CadencePreset,
  customDays: number[],
): number[] | undefined {
  switch (cadence) {
    case "Once":
      return undefined;
    case "Daily":
      return [0, 1, 2, 3, 4, 5, 6];
    case "Weekdays":
      return [1, 2, 3, 4, 5];
    case "ThreePerWeek":
      return [1, 3, 5];
    case "Weekends":
      return [0, 6];
    case "Custom":
    case "Weekly":
      return customDays.length > 0 ? customDays : undefined;
  }
}

function buildInitialState(): OnboardingState {
  const detected = resolveTimezoneLocation();

  try {
    const saved = localStorage.getItem("kinetic_pending_onboarding");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === "object") {
        const savedTz =
          typeof parsed.timezone === "string" && parsed.timezone.trim()
            ? parsed.timezone.trim()
            : detected.timezone;
        const resolved = resolveTimezoneLocation(savedTz);
        const horizonDays = parsed.horizonDays === PRO_HORIZON_DAYS ? PRO_HORIZON_DAYS : FREE_HORIZON_DAYS;
        const bufferDays = horizonDays === PRO_HORIZON_DAYS ? PRO_FLEX_DAYS : FREE_FLEX_DAYS;

        return {
          failureReason: null,
          country:
            typeof parsed.country === "string" && parsed.country.trim()
              ? parsed.country
              : resolved.country,
          countryCode:
            typeof parsed.countryCode === "string"
              ? parsed.countryCode
              : resolved.countryCode,
          timezone: resolved.timezone,
          utcOffset:
            typeof parsed.utcOffset === "string" && parsed.utcOffset.trim()
              ? parsed.utcOffset
              : resolved.utcOffset,
          coordinates: Array.isArray(parsed.coordinates) && parsed.coordinates.length === 2
            ? (parsed.coordinates as [number, number])
            : resolved.coordinates,
          primaryGoal: typeof parsed.primaryGoal === "string" ? parsed.primaryGoal : "",
          primaryFocus: typeof parsed.primaryFocus === "string" ? parsed.primaryFocus : "",
          focusRecurrenceDays: Array.isArray(parsed.focusRecurrenceDays)
            ? parsed.focusRecurrenceDays
            : undefined,
          goalCategory: parsed.goalCategory ?? "custom",
          supportingRoutines: Array.isArray(parsed.supportingRoutines)
            ? parsed.supportingRoutines.slice(0, MAX_ROUTINE_SLOTS)
            : [],
          supportingRoutineCadence:
            parsed.supportingRoutineCadence === "Weekdays" ||
            parsed.supportingRoutineCadence === "ThreePerWeek" ||
            parsed.supportingRoutineCadence === "Weekends"
              ? parsed.supportingRoutineCadence
              : "Daily",
          timeWindow: parsed.timeWindow ?? "dawn",
          contextualTrigger: parsed.contextualTrigger ?? "",
          signatureName: typeof parsed.signatureName === "string" ? parsed.signatureName : "",
          horizonDays,
          bufferDays,
        };
      }
    }
  } catch {
    // Fallback to detected defaults
  }

  return {
    failureReason: null,
    country: detected.country,
    countryCode: detected.countryCode,
    timezone: detected.timezone,
    utcOffset: detected.utcOffset,
    coordinates: detected.coordinates,
    primaryGoal: "",
    primaryFocus: "",
    goalCategory: "custom",
    supportingRoutines: [],
    supportingRoutineCadence: "Daily",
    timeWindow: "dawn",
    contextualTrigger: "",
    signatureName: "",
    horizonDays: FREE_HORIZON_DAYS,
    bufferDays: FREE_FLEX_DAYS,
  };
}

export function OnboardingFlow({ onComplete, isAuthenticated = false }: OnboardingFlowProps) {
  const navigate = useNavigate();
  useAndroidBackNavigation();
  const { resolvedMode } = useThemeContext();
  const prefersReduced = useSafeReducedMotion();

  const [state, setState] = useState<OnboardingState>(() => buildInitialState());
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [tzOpen, setTzOpen] = useState(false);
  const [tzQuery, setTzQuery] = useState("");
  const [showFocusRepeat, setShowFocusRepeat] = useState(false);
  const [focusCadence, setFocusCadence] = useState<CadencePreset>("Once");
  const [focusCustomDays, setFocusCustomDays] = useState<number[]>([]);
  const [customRoutineInput, setCustomRoutineInput] = useState("");
  const [routineCadence, setRoutineCadence] = useState<RoutineSliderCadence>(() => {
    const saved = state.supportingRoutineCadence;
    return saved === "Weekdays" || saved === "ThreePerWeek" || saved === "Weekends" ? saved : "Daily";
  });
  const [submitting, setSubmitting] = useState(false);
  const tzPickerRef = useRef<HTMLDivElement | null>(null);
  const tzSearchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isCapacitorNative()) return;
    try {
      StatusBar.setStyle({
        style: resolvedMode === "dark" ? Style.Dark : Style.Light,
      }).catch(() => {});
    } catch {
      // Graceful fallback
    }
  }, [resolvedMode]);

  useEffect(() => {
    if (!tzOpen) return;
    tzSearchRef.current?.focus();

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (tzPickerRef.current && !tzPickerRef.current.contains(e.target as Node)) {
        setTzOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTzOpen(false);
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [tzOpen]);

  const filteredCountries = useMemo(() => {
    const q = tzQuery.trim().toLowerCase();
    if (!q) return WORLD_COUNTRIES;
    return WORLD_COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.timezone.toLowerCase().includes(q) ||
        c.utcOffset.toLowerCase().includes(q),
    );
  }, [tzQuery]);

  const goalText = state.primaryGoal;
  const trimmedGoal = goalText.trim();
  const charsRemaining = GOAL_CHAR_LIMIT - goalText.length;
  const isOverLimit = charsRemaining < 0;
  const isMultiGoal = detectMultipleObjectives(goalText);
  const cityLabel = formatTimezoneCity(state.timezone);
  const canContinueStep1 = trimmedGoal.length > 0 && !isOverLimit && !submitting;

  const focusText = state.primaryFocus ?? "";
  const trimmedFocus = focusText.trim();
  const canContinueStep2 = trimmedFocus.length > 0 && !submitting;

  const focusSuggestions = useMemo(
    () => getFocusSuggestionsForGoal(trimmedGoal, state.goalCategory),
    [trimmedGoal, state.goalCategory],
  );
  const routineSuggestions = useMemo(
    () => getTailoredRoutines(trimmedGoal, state.goalCategory),
    [trimmedGoal, state.goalCategory],
  );

  const selectedRoutines = state.supportingRoutines;
  const routinesRemaining = Math.max(0, MAX_ROUTINE_SLOTS - selectedRoutines.length);

  const handleGoalChange = (nextText: string) => {
    const domain = nextText.trim() ? classifyGoalDomain(nextText) : "custom";
    setState((prev) => ({
      ...prev,
      primaryGoal: nextText,
      goalCategory: domain,
    }));
  };

  const handleSelectChip = (text: string, domain: OnboardingState["goalCategory"]) => {
    triggerHaptic.light();
    soundEngine.playConfirmation();
    setState((prev) => ({
      ...prev,
      primaryGoal: text,
      goalCategory: domain,
    }));
  };

  const handleSelectHorizon = (days: number, flexDays: number) => {
    triggerHaptic.light();
    soundEngine.playToggle();
    setState((prev) => ({
      ...prev,
      horizonDays: days,
      bufferDays: flexDays,
    }));
  };

  const handleSelectCountry = (entry: CountryEntry) => {
    triggerHaptic.medium();
    soundEngine.playConfirmation();
    setState((prev) => ({
      ...prev,
      country: entry.name,
      countryCode: entry.code,
      timezone: entry.timezone,
      utcOffset: formatUtcOffsetForTimezone(entry.timezone, entry.utcOffset),
      coordinates: entry.coords,
    }));
    setTzQuery("");
    setTzOpen(false);
    if (isCapacitorNative()) {
      Keyboard.hide().catch(() => {});
    }
  };

  const goToStep2 = () => {
    if (!canContinueStep1) return;
    triggerHaptic.light();
    soundEngine.playConfirmation();
    if (isCapacitorNative()) {
      Keyboard.hide().catch(() => {});
    }
    setTzOpen(false);
    // Pre-suggest the clearest domain action only if the user hasn't typed a Focus yet.
    setState((prev) => {
      if ((prev.primaryFocus || "").trim()) return prev;
      const firstSuggestion = getFocusSuggestionsForGoal(trimmedGoal, prev.goalCategory)[0] ?? "";
      return { ...prev, primaryFocus: firstSuggestion };
    });
    setStep(2);
  };

  const goToStep3 = () => {
    if (!canContinueStep2) return;
    triggerHaptic.light();
    soundEngine.playConfirmation();
    if (isCapacitorNative()) {
      Keyboard.hide().catch(() => {});
    }
    setStep(3);
  };

  const handleAddCustomRoutine = () => {
    const clean = customRoutineInput.trim();
    if (!clean || routinesRemaining === 0) return;
    const alreadyExists = selectedRoutines.some(
      (r) => r.toLowerCase() === clean.toLowerCase(),
    );
    if (alreadyExists) {
      setCustomRoutineInput("");
      return;
    }
    triggerHaptic.light();
    soundEngine.playConfirmation();
    setState((prev) => ({
      ...prev,
      supportingRoutines: [...prev.supportingRoutines, clean].slice(0, MAX_ROUTINE_SLOTS),
    }));
    setCustomRoutineInput("");
  };

  const handleToggleRoutine = (title: string) => {
    const exists = selectedRoutines.some((r) => r.toLowerCase() === title.toLowerCase());
    if (exists) {
      triggerHaptic.light();
      soundEngine.playTap();
      setState((prev) => ({
        ...prev,
        supportingRoutines: prev.supportingRoutines.filter(
          (r) => r.toLowerCase() !== title.toLowerCase(),
        ),
      }));
      return;
    }
    if (routinesRemaining === 0) return;
    triggerHaptic.light();
    soundEngine.playConfirmation();
    setState((prev) => ({
      ...prev,
      supportingRoutines: [...prev.supportingRoutines, title].slice(0, MAX_ROUTINE_SLOTS),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      goToStep2();
      return;
    }
    if (step === 2) {
      goToStep3();
      return;
    }
    if (!canContinueStep1 || !canContinueStep2 || submitting) return;

    if (isCapacitorNative()) {
      Keyboard.hide().catch(() => {});
    }
    setSubmitting(true);
    triggerHaptic.medium();
    soundEngine.playConfirmation();

    const focusDays = resolveRecurrenceDaysForFocus(focusCadence, focusCustomDays);
    const routineDays = cadenceToDays(routineCadence);
    const cleanRoutines = selectedRoutines.map((r) => r.trim()).filter(Boolean).slice(0, MAX_ROUTINE_SLOTS);

    try {
      await onComplete({
        ...state,
        primaryGoal: trimmedGoal,
        primaryFocus: trimmedFocus,
        focusRecurrenceDays: focusDays,
        goalCategory: classifyGoalDomain(trimmedGoal, state.goalCategory),
        supportingRoutines: cleanRoutines,
        supportingRoutineCadence: routineCadence,
        supportingRoutineDetails: cleanRoutines.map((title) => ({
          title,
          recurrenceDays: routineDays,
        })),
      });
    } catch {
      setSubmitting(false);
    }
  };

  const finishCtaLabel =
    selectedRoutines.length === 0
      ? "Start with 0 routines"
      : selectedRoutines.length === 1
        ? "Start with 1 routine"
        : `Start with ${selectedRoutines.length} routines`;

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-w-md mx-auto flex-1 flex flex-col justify-between gap-6 min-w-0 py-2 sm:py-6"
      noValidate
    >
      <div className="space-y-5 min-w-0">
        {/* Top Bar: Step Back Navigation (only steps 2–3) + Step Progress */}
        <div className="space-y-3">
          <div className="flex items-center justify-between min-h-[44px] gap-3">
            {step === 1 ? (
              <div className="flex items-center gap-2.5 min-w-0">
                <SystemLogo size={26} />
                <span className="text-[15px] font-semibold text-foreground tracking-tight">
                  Kinetic
                </span>
              </div>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={submitting}
                onClick={() => {
                  triggerHaptic.light();
                  soundEngine.playNavigation();
                  setStep((s) => (s === 3 ? 2 : 1));
                }}
                className="-ml-2 min-h-[44px] px-2.5 rounded-[12px] text-[14px] font-medium text-muted-foreground hover:text-foreground whitespace-nowrap"
                aria-label="Back to previous step"
              >
                <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
                <span>Back</span>
              </Button>
            )}

            <div className="flex items-center gap-2 ml-auto">
              <span className="text-[12px] font-mono text-muted-foreground tabular-nums">
                {step} of 3
              </span>
              {step === 1 && !isAuthenticated && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    triggerHaptic.light();
                    soundEngine.playNavigation();
                    navigate("/auth?mode=signin");
                  }}
                  className="min-h-[44px] px-3.5 rounded-[12px] text-[13px] font-medium gap-1.5 text-foreground whitespace-nowrap"
                >
                  <LogIn className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span>Log in</span>
                </Button>
              )}
            </div>
          </div>

          {/* 3-Step Visual Progress Track */}
          <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
            {([1, 2, 3] as const).map((idx) => (
              <div
                key={idx}
                className={cn(
                  "h-1 rounded-full transition-colors duration-200",
                  idx <= step ? "bg-primary" : "bg-muted",
                )}
              />
            ))}
          </div>
        </div>

        <div className="space-y-5 min-w-0">
          {step === 1 && (
            <motion.div
              key="onboarding-step-1"
              initial={prefersReduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={prefersReduced ? { duration: 0.01 } : { duration: 0.16, ease: "easeOut" }}
              className="space-y-5 min-w-0"
            >
              {/* Heading + Whisper + Timezone */}
              <div className="space-y-1.5 min-w-0">
                <h1 className="text-impact-title font-semibold text-foreground text-balance break-words">
                  What&apos;s one goal you want to finish?
                </h1>
                <p className="text-[14px] text-muted-foreground leading-relaxed text-pretty">
                  Pick just one for now. Everything else waits.
                </p>

                <div ref={tzPickerRef} className="relative flex flex-col items-start pt-1">
                  <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
                    <span className="truncate max-w-[180px]">{cityLabel}</span>
                    <button
                      type="button"
                      aria-expanded={tzOpen}
                      aria-controls="start-timezone-picker"
                      onClick={() => {
                        triggerHaptic.light();
                        setTzOpen((open) => !open);
                      }}
                      className="relative min-h-[32px] px-2.5 rounded-[12px] border border-border bg-muted/50 hover:bg-muted text-[12px] font-medium text-foreground transition-colors cursor-pointer whitespace-nowrap before:absolute before:-inset-1.5 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]"
                    >
                      Change
                    </button>
                  </div>

                  {tzOpen && (
                    <div
                      id="start-timezone-picker"
                      className="absolute top-full left-0 right-0 mt-2 z-40 rounded-[20px] border border-border bg-card shadow-elevated p-3 space-y-2"
                    >
                      <div className="relative flex items-center">
                        <Search
                          className="absolute left-3.5 size-4 text-muted-foreground pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          ref={tzSearchRef}
                          type="text"
                          aria-label="Search country or timezone"
                          value={tzQuery}
                          onChange={(e) => setTzQuery(e.target.value)}
                          placeholder="Search city or country"
                          className="w-full min-h-[44px] h-11 rounded-[12px] border border-border bg-muted/60 pl-10 pr-11 text-[14px] text-foreground placeholder:text-muted-foreground focus:bg-background focus-visible:border-foreground/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                        <button
                          type="button"
                          aria-label="Close timezone picker"
                          onClick={() => {
                            setTzQuery("");
                            setTzOpen(false);
                          }}
                          className="absolute right-0.5 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[12px] text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <X className="size-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div
                        role="listbox"
                        aria-label="Timezone options"
                        className="max-h-48 overflow-y-auto space-y-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                      >
                        {filteredCountries.length === 0 ? (
                          <p className="py-3 text-center text-[13px] text-muted-foreground">
                            No match found.
                          </p>
                        ) : (
                          filteredCountries.map((entry) => {
                            const isSelected = entry.timezone === state.timezone;
                            return (
                              <button
                                key={`${entry.code}-${entry.timezone}`}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => handleSelectCountry(entry)}
                                className={cn(
                                  "w-full min-h-[44px] flex items-center justify-between gap-2 rounded-[12px] px-3 py-2 text-left text-[13px] whitespace-nowrap transition-colors cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                  isSelected
                                    ? "bg-muted border border-border text-foreground font-semibold"
                                    : "text-foreground hover:bg-muted/60 border border-transparent",
                                )}
                              >
                                <span className="truncate min-w-0">
                                  {entry.name}
                                </span>
                                <span className="font-mono text-[12px] text-muted-foreground tabular-nums shrink-0">
                                  {entry.utcOffset}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Goal Input Card */}
              <div className="rounded-[20px] border border-border bg-card p-4 space-y-2">
                <label htmlFor="start-goal-input" className="sr-only">
                  Your goal
                </label>
                <textarea
                  id="start-goal-input"
                  aria-label="Your goal"
                  aria-invalid={isOverLimit}
                  aria-describedby={isOverLimit ? "start-goal-error" : undefined}
                  enterKeyHint="done"
                  rows={2}
                  value={goalText}
                  maxLength={GOAL_CHAR_LIMIT + 10}
                  onChange={(e) => handleGoalChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      if (canContinueStep1) {
                        goToStep2();
                      } else {
                        (e.target as HTMLTextAreaElement).blur();
                      }
                    }
                  }}
                  placeholder="e.g. Run a 5K or pass finals"
                  className={cn(
                    "w-full resize-none rounded-[12px] border border-transparent bg-muted/45 p-3.5 text-[15px] text-foreground placeholder:text-muted-foreground focus:bg-background focus:border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring leading-relaxed transition-colors",
                    isOverLimit && "border-destructive focus-visible:ring-destructive",
                  )}
                />

                <div className="flex items-center justify-between gap-2 min-h-[20px]">
                  <div className="min-w-0">
                    {isOverLimit ? (
                      <p
                        id="start-goal-error"
                        role="alert"
                        className="flex items-center gap-1.5 text-[13px] font-medium text-destructive"
                      >
                        <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>{Math.abs(charsRemaining)} over limit</span>
                      </p>
                    ) : isMultiGoal ? (
                      <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                        <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>Pick one goal at a time.</span>
                      </p>
                    ) : null}
                  </div>
                  <span
                    className={cn(
                      "font-mono text-[12px] tabular-nums shrink-0",
                      isOverLimit
                        ? "text-destructive font-semibold"
                        : charsRemaining < 12
                          ? "text-foreground font-medium"
                          : "text-muted-foreground",
                    )}
                  >
                    {goalText.length} / {GOAL_CHAR_LIMIT}
                  </span>
                </div>
              </div>

              {/* 4 Crisp Goal Chips */}
              <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Example goals">
                {QUICK_CHIPS.map((chip) => {
                  const isSelected = trimmedGoal === chip.text;
                  return (
                    <button
                      key={chip.text}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectChip(chip.text, chip.domain)}
                      className={cn(
                        "min-h-[44px] rounded-[12px] border px-3.5 py-2.5 text-left text-[15px] transition-colors cursor-pointer active:scale-[0.98] flex items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isSelected
                          ? "border-primary bg-primary/10 text-foreground font-semibold"
                          : "border-border bg-card text-foreground hover:bg-muted/60",
                      )}
                    >
                      <span className="truncate min-w-0">{chip.text}</span>
                      {isSelected && (
                        <Check className="size-4 text-kinetic-ink shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Honest 30-Day (Free) vs 90-Day (Pro preview) Selector */}
              <div
                role="radiogroup"
                aria-label="Goal length"
                className="grid grid-cols-2 gap-2.5"
              >
                {HORIZON_OPTIONS.map((option) => {
                  const selected = state.horizonDays === option.days;
                  return (
                    <button
                      key={option.days}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => handleSelectHorizon(option.days, option.flexDays)}
                      className={cn(
                        "min-h-[56px] rounded-[12px] border px-3.5 py-2.5 text-left transition-colors cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        selected
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border bg-muted/40 text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                      )}
                    >
                      <span className="block text-[15px] font-semibold leading-tight text-foreground tabular-nums">
                        {option.label}
                      </span>
                      <span
                        className={cn(
                          "block text-[12px] font-mono tabular-nums mt-0.5 whitespace-nowrap",
                          selected ? "text-kinetic-ink" : "text-muted-foreground",
                        )}
                      >
                        {option.detail}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="onboarding-step-2"
              initial={prefersReduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={prefersReduced ? { duration: 0.01 } : { duration: 0.16, ease: "easeOut" }}
              className="space-y-5 min-w-0"
            >
              {/* Heading answering "What do I actually do today?" */}
              <div className="space-y-1.5 min-w-0">
                <h1 className="text-impact-title font-semibold text-foreground text-balance break-words">
                  What&apos;s your one focus for today?
                </h1>
                <p className="text-[14px] text-muted-foreground leading-relaxed text-pretty">
                  One concrete step toward{" "}
                  <span className="text-foreground font-medium">{trimmedGoal}</span>. Finishing this
                  one task counts the day.
                </p>
              </div>

              {/* Today's 1 Focus Input */}
              <div className="rounded-[20px] border border-border bg-card p-4 space-y-3">
                <label htmlFor="start-focus-input" className="sr-only">
                  Today&apos;s focus
                </label>
                <Input
                  id="start-focus-input"
                  value={focusText}
                  maxLength={FOCUS_CHAR_LIMIT}
                  onChange={(e) =>
                    setState((prev) => ({ ...prev, primaryFocus: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (canContinueStep2) goToStep3();
                    }
                  }}
                  placeholder="Pick or write one step for today"
                  className="min-h-[48px] h-12 rounded-[12px] border-border bg-background px-3.5 text-[15px] font-medium focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
                  autoFocus
                />

                <div className="flex items-center justify-between gap-2 text-[12px] font-mono text-muted-foreground">
                  <span>1 Focus slot · Linked to goal</span>
                  <span className="text-kinetic-ink tabular-nums">
                    Day 1 / {state.horizonDays}
                  </span>
                </div>
              </div>

              {/* Tailored 1-Tap Focus Suggestions */}
              <div className="space-y-2">
                <p className="text-[13px] font-medium text-muted-foreground">
                  Quick ideas
                </p>
                <div className="flex flex-col gap-2" role="group" aria-label="Suggested daily focus">
                  {focusSuggestions.map((suggestion) => {
                    const selected = trimmedFocus === suggestion;
                    return (
                      <button
                        key={suggestion}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          triggerHaptic.light();
                          soundEngine.playConfirmation();
                          setState((prev) => ({ ...prev, primaryFocus: suggestion }));
                        }}
                        className={cn(
                          "min-h-[46px] rounded-[12px] border px-3.5 py-2.5 text-left text-[14px] transition-colors cursor-pointer active:scale-[0.98] flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          selected
                            ? "border-primary bg-primary/10 text-foreground font-semibold"
                            : "border-border bg-card text-foreground hover:bg-muted/60",
                        )}
                      >
                        <span className="min-w-0 truncate">{suggestion}</span>
                        {selected && (
                          <Check className="size-4 text-kinetic-ink shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quiet Optional Repeat Toggle (Default: Today only) */}
              <div className="space-y-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowFocusRepeat((v) => !v)}
                  aria-expanded={showFocusRepeat}
                  className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-muted/40 hover:bg-muted flex items-center justify-between text-[13px] font-medium text-foreground"
                >
                  <span className="flex items-center gap-2">
                    <Repeat className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span>{formatCadenceSummary(focusCadence, focusCustomDays)}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-kinetic-ink">
                    <span>{showFocusRepeat ? "Done" : "Repeat"}</span>
                    <ChevronDown
                      className={cn(
                        "size-3.5 transition-transform duration-150",
                        showFocusRepeat && "rotate-180",
                      )}
                      aria-hidden="true"
                    />
                  </span>
                </Button>

                {showFocusRepeat && (
                  <CadenceSlider
                    cadence={focusCadence}
                    customDays={focusCustomDays}
                    includeOnce
                    hideHeader
                    onChange={(nextCadence, nextDays) => {
                      setFocusCadence(nextCadence);
                      setFocusCustomDays(nextDays);
                    }}
                  />
                )}
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="onboarding-step-3"
              initial={prefersReduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={prefersReduced ? { duration: 0.01 } : { duration: 0.16, ease: "easeOut" }}
              className="space-y-4 min-w-0"
            >
              {/* Heading explaining Focus vs Routines & 0..5 freedom */}
              <div className="space-y-1.5 min-w-0">
                <h1 className="text-impact-title font-semibold text-foreground text-balance break-words">
                  Want small daily routines?
                </h1>
                <p className="text-[14px] text-muted-foreground leading-relaxed text-pretty">
                  Focus is today&apos;s main win. Routines are small supporting habits — pick 0 to 5,
                  or skip and add later.
                </p>
              </div>

              {/* Live 1 Focus + 0..5 Routines Visual Capacity Bar */}
              <div className="flex items-center justify-between gap-3 rounded-[16px] border border-border bg-card px-4 py-3">
                <div className="flex items-center gap-2 text-[13px] font-medium text-foreground min-w-0">
                  <span className="text-kinetic-ink font-semibold">1 Focus</span>
                  <span className="text-muted-foreground" aria-hidden="true">·</span>
                  <span className="tabular-nums text-muted-foreground">
                    {selectedRoutines.length} of {MAX_ROUTINE_SLOTS} routines
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                  <span className="h-2 w-4 rounded-full bg-primary" />
                  {Array.from({ length: MAX_ROUTINE_SLOTS }).map((_, i) => (
                    <span
                      key={i}
                      className={cn(
                        "size-2 rounded-full transition-colors",
                        i < selectedRoutines.length ? "bg-foreground" : "bg-muted",
                      )}
                    />
                  ))}
                </div>
              </div>

              {/* Custom Routine Quick Add */}
              <div className="flex items-center gap-2">
                <Input
                  value={customRoutineInput}
                  disabled={submitting || routinesRemaining === 0}
                  maxLength={80}
                  onChange={(e) => setCustomRoutineInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomRoutine();
                    }
                  }}
                  placeholder={
                    routinesRemaining === 0
                      ? "All 5 routine slots filled"
                      : "Add your own routine"
                  }
                  aria-label="Add custom routine"
                  className="min-h-[44px] h-11 rounded-[12px] border-border bg-card px-3.5 text-[15px] focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={!customRoutineInput.trim() || routinesRemaining === 0 || submitting}
                  onClick={handleAddCustomRoutine}
                  aria-label="Add routine"
                  className="min-h-[44px] px-3.5 rounded-[12px] shrink-0"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  <span>Add</span>
                </Button>
              </div>

              {/* Custom-added routines (ones typed manually outside suggestions) */}
              {selectedRoutines.some(
                (r) => !routineSuggestions.some((s) => s.toLowerCase() === r.toLowerCase()),
              ) && (
                <div className="flex flex-wrap gap-2" aria-label="Custom routines">
                  {selectedRoutines
                    .filter(
                      (r) => !routineSuggestions.some((s) => s.toLowerCase() === r.toLowerCase()),
                    )
                    .map((title) => (
                      <button
                        key={title}
                        type="button"
                        onClick={() => handleToggleRoutine(title)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-primary bg-primary/10 px-3.5 py-2 text-[13px] font-medium text-foreground hover:bg-primary/15 cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="truncate max-w-[200px]">{title}</span>
                        <X className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                      </button>
                    ))}
                </div>
              )}

              {/* Magnetic Slider for chosen routines' repeat rhythm */}
              {selectedRoutines.length > 0 && (
                <MagneticSlider
                  options={ROUTINE_CADENCE_OPTIONS}
                  value={routineCadence}
                  onChange={(val) => setRoutineCadence(val)}
                  label="Routine rhythm"
                  ariaLabel="Routine rhythm"
                  disabled={submitting}
                />
              )}

              {/* Goal-Matched Suggestions */}
              <div className="space-y-2">
                <p className="text-[13px] font-medium text-muted-foreground">
                  Suggested for {trimmedGoal}
                </p>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Suggested routines">
                  {routineSuggestions.map((title) => {
                    const isSelected = selectedRoutines.some(
                      (r) => r.toLowerCase() === title.toLowerCase(),
                    );
                    const disabledChip = !isSelected && routinesRemaining === 0;
                    return (
                      <button
                        key={title}
                        type="button"
                        aria-pressed={isSelected}
                        disabled={disabledChip || submitting}
                        onClick={() => handleToggleRoutine(title)}
                        className={cn(
                          "min-h-[44px] rounded-[12px] border px-3.5 py-2 text-left text-[13px] transition-colors cursor-pointer active:scale-[0.98] flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 disabled:cursor-not-allowed",
                          isSelected
                            ? "border-primary bg-primary/10 text-foreground font-semibold"
                            : "border-border bg-card text-foreground hover:bg-muted/60",
                        )}
                      >
                        <span className="truncate max-w-[240px]">{title}</span>
                        {isSelected && (
                          <Check className="size-3.5 text-kinetic-ink shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </div>

      {/* Primary Step Action */}
      <div className="pt-2">
        {step === 1 && (
          <Button
            type="submit"
            size="lg"
            disabled={!canContinueStep1}
            className="w-full min-h-[50px] rounded-[12px] text-[15px] font-semibold bg-primary hover:bg-primary-hover text-primary-foreground disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 active:scale-[0.98]"
          >
            <span>Next: Today&apos;s focus</span>
            <ArrowRight className="size-4 ml-1.5" aria-hidden="true" />
          </Button>
        )}
        {step === 2 && (
          <Button
            type="submit"
            size="lg"
            disabled={!canContinueStep2}
            className="w-full min-h-[50px] rounded-[12px] text-[15px] font-semibold bg-primary hover:bg-primary-hover text-primary-foreground disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 active:scale-[0.98]"
          >
            <span>Next: Optional routines</span>
            <ArrowRight className="size-4 ml-1.5" aria-hidden="true" />
          </Button>
        )}
        {step === 3 && (
          <Button
            type="submit"
            size="lg"
            loading={submitting}
            disabled={!canContinueStep1 || !canContinueStep2 || submitting}
            className="w-full min-h-[50px] rounded-[12px] text-[15px] font-semibold gap-1.5 bg-primary hover:bg-primary-hover text-primary-foreground disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
          >
            <span>{finishCtaLabel}</span>
            {!submitting && <ArrowRight className="size-4 shrink-0" aria-hidden="true" />}
          </Button>
        )}
      </div>
    </form>
  );
}

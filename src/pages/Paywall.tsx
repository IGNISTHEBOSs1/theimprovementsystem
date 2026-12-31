// src/pages/Paywall.tsx
import React, { useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { triggerHaptic } from "@/lib/haptics";
import { OnboardingState } from "@/components/onboarding/types";
import { optIntoFreeTier } from "@/services/monetizationService";
import { PaywallView } from "@/components/paywall";
import { useAuth } from "@/hooks/useAuth";
import { useAndroidBackNavigation } from "@/hooks/useAndroidBackNavigation";
import { resolveTimezoneLocation } from "@/lib/timezoneLookup";

function loadFallbackOnboardingState(profileTimezone?: string | null): OnboardingState {
  const detected = resolveTimezoneLocation(profileTimezone || undefined);
  try {
    const raw = localStorage.getItem("kinetic_pending_onboarding");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        const parsedTz =
          typeof parsed.timezone === "string" && parsed.timezone.trim()
            ? parsed.timezone.trim()
            : detected.timezone;
        const resolved = resolveTimezoneLocation(parsedTz);
        return {
          failureReason: parsed.failureReason ?? null,
          country: parsed.country || resolved.country,
          countryCode: parsed.countryCode || resolved.countryCode,
          timezone: resolved.timezone,
          utcOffset: parsed.utcOffset || resolved.utcOffset,
          coordinates: parsed.coordinates ?? resolved.coordinates,
          primaryGoal: parsed.primaryGoal ?? "",
          goalCategory: parsed.goalCategory ?? "custom",
          supportingRoutines: Array.isArray(parsed.supportingRoutines) ? parsed.supportingRoutines : [],
          timeWindow: parsed.timeWindow ?? "dawn",
          contextualTrigger: parsed.contextualTrigger ?? "",
          horizonDays: parsed.horizonDays === 90 ? 90 : 30,
          bufferDays: parsed.horizonDays === 90 ? 9 : 3,
        };
      }
    }
  } catch {
    // fallback below
  }

  return {
    failureReason: null,
    country: detected.country,
    countryCode: detected.countryCode,
    timezone: detected.timezone,
    utcOffset: detected.utcOffset,
    coordinates: detected.coordinates,
    primaryGoal: "",
    goalCategory: "custom",
    supportingRoutines: [],
    timeWindow: "dawn",
    contextualTrigger: "",
    horizonDays: 30,
    bufferDays: 3,
  };
}

export default function Paywall() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromOnboarding = searchParams.get("from") === "onboarding";
  useAndroidBackNavigation();
  const { user, profile } = useAuth();

  const onboardingState = useMemo<OnboardingState>(() => {
    const saved = loadFallbackOnboardingState(profile?.timezone);
    return {
      ...saved,
      primaryGoal: saved.primaryGoal || profile?.primary_goal || "Finish my goal",
      timezone: saved.timezone || profile?.timezone || "UTC",
    };
  }, [profile?.primary_goal, profile?.timezone]);

  const completeEarlyAccessExit = () => {
    try {
      localStorage.setItem("kinetic_paywall_completed", "true");
    } catch {
      // ignore storage errors
    }
    optIntoFreeTier();
    if (user) {
      navigate("/", { replace: true });
    } else {
      navigate("/auth?mode=signup", { replace: true });
    }
  };

  const handleBack = () => {
    triggerHaptic.light();
    if (fromOnboarding && !user) {
      navigate("/onboarding", { replace: true });
    } else if (user) {
      navigate("/", { replace: true });
    } else {
      navigate(-1);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-background text-foreground flex flex-col overflow-y-auto overflow-x-clip pt-[calc(env(safe-area-inset-top,0px)+12px)] pb-[calc(env(safe-area-inset-bottom,0px)+28px)] px-5 sm:px-6 lg:px-8">
      <div className="w-full max-w-4xl mx-auto flex-1 flex flex-col">
        <div className="min-h-11 flex items-center justify-start mb-4 sm:mb-6">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center justify-center -ml-2 min-h-[44px] min-w-[44px] p-2 text-muted-foreground hover:text-foreground transition-[transform,color] duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
            aria-label="Back"
          >
            <ArrowLeft className="h-5 w-5 stroke-[2]" />
          </button>
        </div>

        <div className="flex-1 flex flex-col justify-center py-2">
          <PaywallView
            onboardingState={onboardingState}
            onContinueUnmonitored={completeEarlyAccessExit}
          />
        </div>
      </div>
    </div>
  );
}

// src/components/dashboard/FirstLaunchState.tsx
import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { markAppTourPending } from "@/components/onboarding/AppTour";
import { OnboardingState } from "@/components/onboarding/types";
import { useAuth } from "@/hooks/useAuth";
import { useDashboardDataContext } from "@/providers/DashboardDataProvider";
import { toast } from "@/hooks/use-toast";
import { AtomDemo } from "@/components/ui/loading-screen";
import { WaitChecklist } from "@/components/ui/wait-checklist";
import {
  saveSystemPreferences,
  verifyIsNewAccount,
  clearPendingOnboardingStorage,
} from "@/lib/onboardingPreferences";
import { startReverseTrial } from "@/services/monetizationService";
import { getServerLocalDate, toServerLocalDate } from "@/lib/serverTime";
import { addDaysToDateKey } from "@/lib/paceEngine";

interface FirstLaunchStateProps {
  name: string;
}

export function FirstLaunchState({ name }: FirstLaunchStateProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, profile, updateProfile, completeFirstLaunch } = useAuth();
  const {
    state: dashboardState,
    loading: dashboardLoading,
    seedOnboardingRoutines,
    reload,
  } = useDashboardDataContext();
  const [isFinishing, setIsFinishing] = useState(false);
  const hydratedRef = useRef(false);

  const handleComplete = useCallback(async (state: OnboardingState, isAutoHydration = false) => {
    setIsFinishing(true);
    try {
      const serverLocal = await getServerLocalDate(state.timezone).catch(() =>
        toServerLocalDate(new Date(), state.timezone || "UTC"),
      );
      const horizonDays = state.horizonDays === 90 ? 90 : 30;
      const startDateKey = serverLocal.dateStr;
      const targetDateStr = addDaysToDateKey(startDateKey, horizonDays);

      // If user is authenticated, verify whether this account is genuinely new
      // before auto-applying pre-signup onboarding data.
      if (user) {
        if (isAutoHydration) {
          const verification = verifyIsNewAccount(profile, dashboardState?.quests);
          if (!verification.isNewAccount) {
            clearPendingOnboardingStorage();
            return;
          }
        }

        // Persist execution window, region metadata, and signature name locally
        saveSystemPreferences({
          timeWindow: state.timeWindow,
          horizonDays,
          bufferDays: state.bufferDays || Math.max(1, Math.round(horizonDays * 0.1)),
          goalStartDate: startDateKey,
          goalTargetDate: targetDateStr,
          failureReason: state.failureReason,
          country: state.country,
          utcOffset: state.utcOffset,
          signatureName: state.signatureName?.trim() || "",
        });

        // Seed Primary Focus + supporting routines FIRST (before updating profile.timezone,
        // which triggers DashboardDataProvider's timezone-dependent reload effect).
        const routineSeeds =
          state.supportingRoutineDetails && state.supportingRoutineDetails.length > 0
            ? state.supportingRoutineDetails
            : state.supportingRoutines || [];
        if (seedOnboardingRoutines && (state.primaryGoal || state.primaryFocus || routineSeeds.length > 0)) {
          try {
            await seedOnboardingRoutines(routineSeeds, state.primaryGoal, {
              focusTitle: state.primaryFocus,
              focusRecurrenceDays: state.focusRecurrenceDays,
            });
          } catch (rErr) {
            console.warn("Could not seed onboarding commitments:", rErr);
          }
        }

        const trimmedName = state.signatureName?.trim();
        await updateProfile({
          ...(trimmedName ? { username: trimmedName } : {}),
          primary_goal: state.primaryGoal,
          primary_goal_start_date: startDateKey,
          primary_goal_target_date: targetDateStr,
          timezone: state.timezone,
        });

        const { error: launchErr } = await completeFirstLaunch();
        if (launchErr) {
          console.warn("First launch flag update warning:", launchErr);
        }

        if (reload) {
          await reload();
        }

        clearPendingOnboardingStorage();

        // Start the 14-day Pro preview and trigger the guided Dashboard tour
        startReverseTrial();
        markAppTourPending(user.id);

        toast({
          title: "You're all set",
          description: "Your goal, focus, and routines are ready.",
        });
        navigate("/", { replace: true });
      } else {
        // Persist pre-signup onboarding choices without starting the trial before signup
        saveSystemPreferences({
          timeWindow: state.timeWindow,
          horizonDays,
          bufferDays: state.bufferDays || Math.max(1, Math.round(horizonDays * 0.1)),
          goalStartDate: startDateKey,
          goalTargetDate: targetDateStr,
          failureReason: state.failureReason,
          country: state.country,
          utcOffset: state.utcOffset,
          signatureName: state.signatureName?.trim() || "",
        });

        localStorage.setItem(
          "kinetic_pending_onboarding",
          JSON.stringify({
            ...state,
            horizonDays,
            bufferDays: state.bufferDays || Math.max(1, Math.round(horizonDays * 0.1)),
            primary_goal_target_date: targetDateStr,
          })
        );
        localStorage.setItem("kinetic_onboarding_done", "true");

        navigate("/auth?mode=signup", { replace: true });
      }
    } catch (err) {
      console.error("Failed to complete onboarding:", err);
      if (user) {
        await completeFirstLaunch();
        if (location.pathname === "/onboarding") navigate("/", { replace: true });
      } else {
        navigate("/auth?mode=signup", { replace: true });
      }
    } finally {
      setIsFinishing(false);
    }
  }, [
    user,
    profile,
    dashboardState?.quests,
    updateProfile,
    seedOnboardingRoutines,
    completeFirstLaunch,
    reload,
    navigate,
    location.pathname,
  ]);

  // If the user completed unauthenticated onboarding + paywall and just signed up,
  // verify their account is genuinely new and apply their saved focus + routines automatically.
  useEffect(() => {
    if (!user || dashboardLoading || hydratedRef.current) return;
    try {
      const done = localStorage.getItem("kinetic_onboarding_done") === "true";
      const raw = localStorage.getItem("kinetic_pending_onboarding");
      if (done && raw) {
        const verification = verifyIsNewAccount(profile, dashboardState?.quests);
        if (!verification.isNewAccount) {
          clearPendingOnboardingStorage();
          return;
        }
        const parsed = JSON.parse(raw) as OnboardingState;
        if (parsed && parsed.primaryGoal) {
          hydratedRef.current = true;
          void handleComplete(parsed, true);
        }
      }
    } catch {
      // Ignore malformed storage
    }
  }, [user, profile, dashboardState?.quests, dashboardLoading, handleComplete]);

  return (
    <div className="relative min-h-[100dvh] w-full bg-background text-foreground flex flex-col items-center justify-start overflow-y-auto overflow-x-clip pt-[calc(env(safe-area-inset-top,0px)+8px)] pb-[calc(env(safe-area-inset-bottom,0px)+16px)] px-5 sm:px-6">
      {/* Environmental light layer matching app shell */}
      <div className="env-light-layer pointer-events-none" aria-hidden="true" />

      <div className="relative z-10 w-full max-w-xl mx-auto min-w-0 flex-1 flex flex-col items-stretch justify-start">
        {isFinishing ? (
          <div className="flex flex-col items-center justify-center gap-5 text-center my-auto py-12">
            <AtomDemo size={44} />
            <WaitChecklist
              steps={[
                "Saving goal",
                "Pinning focus",
                "Opening Home",
              ]}
              label="Setting up your focus"
            />
          </div>
        ) : (
          <OnboardingFlow onComplete={handleComplete} isAuthenticated={Boolean(user)} />
        )}
      </div>
    </div>
  );
}

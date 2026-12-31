import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import SystemBar from "@/components/system-bar/SystemBar";
import { DashboardDataProvider } from "@/providers/DashboardDataProvider";
import { ViewportNavDiagnostic } from "@/components/diagnostics/ViewportNavDiagnostic";
import { CommandPalette } from "@/components/shared/CommandPalette";
import { useDashboardDataContext } from "@/providers/DashboardDataProvider";
import { deriveGuideFeed } from "@/lib/guidance";
import {
  GUIDE_FEEDBACK_UPDATED_EVENT,
  getActiveDismissalFilters,
  readGuideFeedback,
} from "@/lib/guideFeedback";
import { loadSystemPreferences } from "@/lib/onboardingPreferences";
import { resolveGoalHorizonDays, toLocalDateKey } from "@/lib/trajectory";
import { getEffectiveEntitlements, getSubscriptionState } from "@/services/monetizationService";
import {
  buildGuideSignalKey,
  buildTasksSignalKey,
  isGuideSignalUnseen,
  isTasksSignalUnseen,
  markGuideSignalSeen,
  markTasksSignalSeen,
} from "@/lib/navSignals";
import { triggerHaptic } from "@/lib/haptics";
import { isTouchInEdgeExclusionZone } from "@/lib/gestures";
import { useGlobalShortcuts } from "@/hooks/useGlobalShortcuts";
import { useAndroidBackNavigation } from "@/hooks/useAndroidBackNavigation";
import { notifyBundleHealthy } from "@/services/otaUpdateService";

const NAV_ROUTES = ["/", "/journey", "/quests", "/mentor", "/profile"] as const;

interface AppLayoutProps {
  children: React.ReactNode;
}

export default function AppLayout({ children }: AppLayoutProps) {
  const { user, profile } = useAuth();
  return (
    <DashboardDataProvider userId={user?.id} timezone={profile?.timezone}>
      <AppLayoutContent userId={user?.id} profile={profile}>{children}</AppLayoutContent>
    </DashboardDataProvider>
  );
}

function AppLayoutContent({
  children,
  userId,
  profile,
}: AppLayoutProps & {
  userId?: string;
  profile: ReturnType<typeof useAuth>["profile"];
}) {
  const location = useLocation();
  const navigate = useNavigate();
  useGlobalShortcuts();
  useAndroidBackNavigation();

  useEffect(() => {
    void notifyBundleHealthy();
  }, []);

  const {
    state,
    loading,
    activeQuests,
    primaryFocusQuest,
    completedFocusToday,
    lastMissedQuest,
    todayStr,
    serverNowMs,
    completions,
  } = useDashboardDataContext();
  const [seenRevision, setSeenRevision] = useState(0);
  const [feedbackRevision, setFeedbackRevision] = useState(0);

  useEffect(() => {
    const bump = () => setFeedbackRevision((r) => r + 1);
    window.addEventListener(GUIDE_FEEDBACK_UPDATED_EVENT, bump);
    window.addEventListener("kinetic:preferences-updated", bump);
    window.addEventListener("storage", bump);
    return () => {
      window.removeEventListener(GUIDE_FEEDBACK_UPDATED_EVENT, bump);
      window.removeEventListener("kinetic:preferences-updated", bump);
      window.removeEventListener("storage", bump);
    };
  }, []);

  const safeQuests = useMemo(
    () => (Array.isArray(state?.quests) ? state.quests.filter(Boolean) : []),
    [state?.quests],
  );
  const safeCompletions = useMemo(
    () => (Array.isArray(completions) ? completions.filter(Boolean) : []),
    [completions],
  );
  const guideSignalKey = useMemo(() => {
    if (loading || (safeQuests.length === 0 && safeCompletions.length === 0)) return "";
    const tz = profile?.timezone || "UTC";
    const effectiveNowMs = serverNowMs ?? Date.now();
    const effectiveTodayStr = todayStr || toLocalDateKey(effectiveNowMs, tz);
    const systemPrefs = loadSystemPreferences();
    const entitlements = getEffectiveEntitlements(getSubscriptionState());
    const activeHorizonDays = resolveGoalHorizonDays({
      preferredHorizonDays: systemPrefs?.horizonDays,
      entitlementHorizonDays: entitlements.horizonDays,
      hasProAccess: entitlements.hasProAccess,
    });
    const goalStartDate =
      profile?.primary_goal_start_date ||
      systemPrefs?.goalStartDate ||
      (profile?.created_at ? toLocalDateKey(profile.created_at, tz) : effectiveTodayStr) ||
      null;
    const feedback = readGuideFeedback(userId);
    const dismissalFilters = getActiveDismissalFilters(feedback, effectiveNowMs);

    const feed = deriveGuideFeed(safeQuests, tz, {
      primaryGoal: profile?.primary_goal,
      startDate: goalStartDate,
      targetDate: profile?.primary_goal_target_date,
      timeWindow: systemPrefs?.timeWindow,
      horizonDays: activeHorizonDays,
      timezone: tz,
      todayStr: effectiveTodayStr,
      nowMs: effectiveNowMs,
      completions: safeCompletions,
      pausePeriods: profile?.goal_pauses ?? undefined,
      ignoredRanges: feedback.ignoredStretches,
      dismissedIds: dismissalFilters.dismissedIds,
      dismissedFingerprints: dismissalFilters.dismissedFingerprints,
    });
    return buildGuideSignalKey(feed.guidance, feed.insights, dismissalFilters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    loading,
    safeQuests,
    safeCompletions,
    profile?.timezone,
    profile?.primary_goal,
    profile?.primary_goal_start_date,
    profile?.primary_goal_target_date,
    profile?.created_at,
    profile?.goal_pauses,
    todayStr,
    serverNowMs,
    userId,
    feedbackRevision,
  ]);

  const tasksSignalKey = useMemo(
    () =>
      buildTasksSignalKey({
        loading,
        hasFocusToday: Boolean(primaryFocusQuest),
        completedFocusToday: Boolean(completedFocusToday),
        hasMissedToRecommit: Boolean(lastMissedQuest),
        todayStr,
      }),
    [loading, primaryFocusQuest, completedFocusToday, lastMissedQuest, todayStr],
  );

  // Clear indicator dots as soon as the user acknowledges the page.
  useEffect(() => {
    if (loading) return;
    if (location.pathname.startsWith("/mentor") && guideSignalKey) {
      if (isGuideSignalUnseen(userId, guideSignalKey)) {
        markGuideSignalSeen(userId, guideSignalKey);
        setSeenRevision((r) => r + 1);
      }
    }
    if (location.pathname.startsWith("/quests") && tasksSignalKey) {
      if (isTasksSignalUnseen(userId, tasksSignalKey)) {
        markTasksSignalSeen(userId, tasksSignalKey);
        setSeenRevision((r) => r + 1);
      }
    }
  }, [location.pathname, loading, userId, guideSignalKey, tasksSignalKey]);

  const activeQuestCount = activeQuests?.length ?? 0;
  // Re-evaluate seen state whenever seenRevision bumps.
  const hasMentorInsight = useMemo(
    () => isGuideSignalUnseen(userId, guideSignalKey),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId, guideSignalKey, seenRevision],
  );
  const hasTasksAction = useMemo(
    () => isTasksSignalUnseen(userId, tasksSignalKey),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId, tasksSignalKey, seenRevision],
  );
  const isOnboarding = Boolean(profile && !profile.has_completed_first_launch);

  const touchStartRef = useRef<{ x: number; y: number; time: number; valid: boolean } | null>(null);

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    const viewportWidth =
      typeof window !== "undefined"
        ? window.innerWidth || document.documentElement?.clientWidth || 390
        : 390;
    if (isTouchInEdgeExclusionZone(touch.clientX, viewportWidth)) {
      touchStartRef.current = null;
      return;
    }

    const target = e.target as HTMLElement | null;

    // ATTENTIVE CHECK: strictly ignore touch if originating inside:
    // - Sliders or swipe-to-confirm tracks
    // - Form controls: input, textarea, select, button, slider
    // - Any element marked data-prevent-swipe
    if (
      target?.closest(
        '[data-prevent-swipe], .swipe-to-complete, button, input, textarea, select, [role="slider"], [role="scrollbar"]'
      )
    ) {
      touchStartRef.current = null;
      return;
    }

    // Check if any parent element is horizontally scrollable
    let el: HTMLElement | null = target;
    let isScrollableX = false;
    while (el && el !== e.currentTarget) {
      const style = window.getComputedStyle(el);
      if (
        (style.overflowX === "auto" || style.overflowX === "scroll") &&
        el.scrollWidth > el.clientWidth
      ) {
        isScrollableX = true;
        break;
      }
      el = el.parentElement;
    }

    if (isScrollableX) {
      touchStartRef.current = null;
      return;
    }

    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
      valid: true,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    if (!touchStartRef.current || !touchStartRef.current.valid) return;
    const touch = e.changedTouches[0];
    const deltaX = touch.clientX - touchStartRef.current.x;
    const deltaY = touch.clientY - touchStartRef.current.y;
    const elapsed = Date.now() - touchStartRef.current.time;
    touchStartRef.current = null;

    // Attentive constraints:
    // Fast (< 500ms), sufficient distance (> 65px), and strictly horizontal (|deltaX| > |deltaY| * 2)
    if (elapsed > 500 || Math.abs(deltaX) < 65 || Math.abs(deltaX) < Math.abs(deltaY) * 2) {
      return;
    }

    const currentPath = location.pathname;
    const currentIndex = NAV_ROUTES.findIndex((r) =>
      r === "/" ? currentPath === "/" : currentPath.startsWith(r)
    );
    if (currentIndex === -1) return;

    if (deltaX < -65) {
      // Swiped Left -> go to Next tab
      if (currentIndex < NAV_ROUTES.length - 1) {
        triggerHaptic("selection");
        navigate(NAV_ROUTES[currentIndex + 1]);
      }
    } else if (deltaX > 65) {
      // Swiped Right -> go to Previous tab
      if (currentIndex > 0) {
        triggerHaptic("selection");
        navigate(NAV_ROUTES[currentIndex - 1]);
      }
    }
  };

  return (
    <div className="h-[100dvh] min-h-[100dvh] w-full bg-background text-foreground flex flex-col md:flex-row overflow-hidden overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-background focus:text-foreground focus:border focus:border-border focus:shadow-elevated focus:ring-2 focus:ring-primary focus:outline-none text-xs font-semibold"
      >
        Skip to content
      </a>
      <div className="env-light-layer" aria-hidden="true" />
      {!isOnboarding && <ViewportNavDiagnostic />}
      {!isOnboarding && <CommandPalette />}

      {!isOnboarding && (
        <SystemBar
          username={profile?.username ?? "Member"}
          activeQuestCount={activeQuestCount}
          hasTasksAction={hasTasksAction}
          hasMentorInsight={hasMentorInsight}
        />
      )}

      {/* ── Content area with attentive swipe-to-navigate ─────────── */}
      <main
        id="main-content"
        tabIndex={-1}
        onTouchStart={isOnboarding ? undefined : handleTouchStart}
        onTouchEnd={isOnboarding ? undefined : handleTouchEnd}
        className={
          isOnboarding
            ? "flex-1 min-w-0 h-full overflow-y-auto overflow-x-clip bg-background focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset border-0 shadow-none"
            : "flex-1 min-w-0 h-full overflow-y-auto overflow-x-clip pt-[env(safe-area-inset-top,0px)] pb-[calc(88px+env(safe-area-inset-bottom,0px))] md:pt-0 md:pb-0 bg-background focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset border-0 shadow-none"
        }
      >
        {children}
      </main>
    </div>
  );
}

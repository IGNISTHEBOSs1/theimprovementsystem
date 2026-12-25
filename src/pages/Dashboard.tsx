import { useEffect, useId, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, History, Settings, X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FirstLaunchState } from "@/components/dashboard/FirstLaunchState";
import { AppTour } from "@/components/onboarding/AppTour";
import { DashboardHeroCard } from "@/components/dashboard/DashboardHeroCard";
import { DashboardRoutinesCard } from "@/components/dashboard/DashboardRoutinesCard";
import { DashboardActivityCard } from "@/components/dashboard/DashboardActivityCard";
import {
  buildActivityMatrix28,
  buildDailyActivityMap,
} from "@/components/dashboard/activityData";
import { EditTaskDialog, type EditTaskUpdates } from "@/components/quests/EditTaskDialog";
import { useAuth } from "@/hooks/useAuth";
import { useDashboardDataContext } from "@/providers/DashboardDataProvider";
import { isQuestResolvedToday, MAX_ROUTINE_SLOTS } from "@/hooks/useDashboardData";
import { toast } from "@/hooks/use-toast";
import {
  deriveFollowThroughRate,
  deriveGoalPace,
  deriveGoalStats,
  resolveGoalHorizonDays,
  toLocalDateKey,
} from "@/lib/trajectory";
import { deriveGoalCompletionEvents } from "@/lib/completionsSync";
import { executeCompletionWithUndo } from "@/lib/completionUndoToast";
import { deriveInsights } from "@/lib/insights";
import { deriveGuidance } from "@/lib/guidance";
import {
  clearPendingOnboardingStorage,
  loadSystemPreferences,
  verifyIsNewAccount,
} from "@/lib/onboardingPreferences";
import { soundEngine } from "@/hooks/useSoundEffects";
import { type Quest, getQuestRole } from "@/types/quest";
import {
  BILLING_LIVE,
  dismissTrialBanner,
  getEffectiveEntitlements,
  getSubscriptionState,
  startReverseTrial,
} from "@/services/monetizationService";

/**
 * Sculpted Studio Glass Backdrop:
 * Combines directional tonal lighting, sweeping trajectory arcs, concentric
 * orbital contours, a masked precision dot field, and optical film grain so
 * frosted glass panes visibly refract real geometry and light from top to bottom.
 */
function DashboardAtmosphere() {
  const uid = useId().replace(/:/g, "");
  const grainId = `${uid}-grain`;
  const sweepPrimaryId = `${uid}-sweep-p`;
  const sweepNeutralId = `${uid}-sweep-n`;
  const orbitGradId = `${uid}-orbit`;
  const beamGradId = `${uid}-beam`;
  const gridMaskId = `${uid}-grid-mask`;
  const dotPatternId = `${uid}-dots`;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
    >
      {/* 1. Directional studio tonal wash (light mode: pearl-to-cool-mist, dark mode: obsidian-to-slate) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(142deg, hsl(var(--foreground) / 0.09) 0%, hsl(var(--background) / 0) 42%, hsl(var(--primary) / 0.08) 76%, hsl(var(--foreground) / 0.06) 100%)",
        }}
      />

      {/* 2. Sculpted luminous light pools positioned directly behind glass card edges */}
      <div
        className="absolute -top-[140px] -left-[120px] h-[640px] w-[640px] rounded-full blur-[72px]"
        style={{
          background:
            "radial-gradient(circle, hsl(var(--primary) / 0.34) 0%, hsl(var(--primary) / 0.14) 38%, transparent 72%)",
        }}
      />
      <div
        className="absolute top-[10%] left-[24%] h-[420px] w-[520px] rounded-full blur-[80px] opacity-85"
        style={{
          background:
            "radial-gradient(ellipse, hsl(var(--foreground) / 0.18) 0%, hsl(var(--foreground) / 0.06) 44%, transparent 74%)",
        }}
      />
      <div
        className="absolute top-[22%] -right-[140px] h-[620px] w-[620px] rounded-full blur-[68px]"
        style={{
          background:
            "radial-gradient(circle, hsl(var(--foreground) / 0.22) 0%, hsl(var(--primary) / 0.16) 42%, transparent 72%)",
        }}
      />
      <div
        className="absolute top-[56%] -left-[90px] h-[540px] w-[540px] rounded-full blur-[76px]"
        style={{
          background:
            "radial-gradient(circle, hsl(var(--primary) / 0.24) 0%, hsl(var(--foreground) / 0.08) 46%, transparent 74%)",
        }}
      />
      <div
        className="absolute -bottom-[120px] right-[8%] h-[580px] w-[620px] rounded-full blur-[74px]"
        style={{
          background:
            "radial-gradient(ellipse, hsl(var(--primary) / 0.22) 0%, hsl(var(--foreground) / 0.10) 44%, transparent 74%)",
        }}
      />

      {/* 3. Crisp architectural trajectory arcs & glass-refraction ribbons (blur across card seams!) */}
      <svg
        viewBox="0 0 1200 1000"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full opacity-95 dark:opacity-100"
      >
        <defs>
          <linearGradient id={sweepPrimaryId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0" />
            <stop offset="28%" stopColor="hsl(var(--primary))" stopOpacity="0.34" />
            <stop offset="56%" stopColor="hsl(var(--foreground))" stopOpacity="0.22" />
            <stop offset="85%" stopColor="hsl(var(--primary))" stopOpacity="0.26" />
            <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
          </linearGradient>

          <linearGradient id={sweepNeutralId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="hsl(var(--foreground))" stopOpacity="0.20" />
            <stop offset="48%" stopColor="hsl(var(--foreground))" stopOpacity="0.06" />
            <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0.22" />
          </linearGradient>

          <linearGradient id={orbitGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.55" />
            <stop offset="50%" stopColor="hsl(var(--foreground))" stopOpacity="0.24" />
            <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0.06" />
          </linearGradient>

          <linearGradient id={beamGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="hsl(var(--foreground))" stopOpacity="0.16" />
            <stop offset="45%" stopColor="hsl(var(--primary))" stopOpacity="0.12" />
            <stop offset="100%" stopColor="hsl(var(--foreground))" stopOpacity="0" />
          </linearGradient>

          <radialGradient id={gridMaskId} cx="52%" cy="44%" r="58%">
            <stop offset="0%" stopColor="hsl(0 0% 100%)" stopOpacity="1" />
            <stop offset="68%" stopColor="hsl(0 0% 100%)" stopOpacity="0.55" />
            <stop offset="100%" stopColor="hsl(0 0% 100%)" stopOpacity="0" />
          </radialGradient>

          <pattern
            id={dotPatternId}
            width="28"
            height="28"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1" cy="1" r="1.05" fill="hsl(var(--foreground) / 0.16)" />
          </pattern>

          <mask id={`${uid}-mask`}>
            <rect width="1200" height="1000" fill={`url(#${gridMaskId})`} />
          </mask>
        </defs>

        {/* Masked architectural micro-dot matrix */}
        <rect
          width="1200"
          height="1000"
          fill={`url(#${dotPatternId})`}
          mask={`url(#${uid}-mask)`}
        />

        {/* Soft diagonal volumetric light ribbon crossing behind Hero <-> Routines seam */}
        <polygon
          points="80,-40 430,-40 940,1040 520,1040"
          fill={`url(#${beamGradId})`}
          opacity="0.55"
        />

        {/* Sweeping refractive glass-lens ribbons crossing under all major cards */}
        <path
          d="M -120 790 C 180 560, 480 420, 1280 210 L 1280 330 C 520 530, 210 680, -120 930 Z"
          fill={`url(#${sweepPrimaryId})`}
          opacity="0.62"
        />
        <path
          d="M -100 180 C 310 120, 680 360, 1280 650 L 1280 790 C 640 510, 280 290, -100 320 Z"
          fill={`url(#${sweepNeutralId})`}
          opacity="0.58"
        />

        {/* Concentric orbital trajectory lines — turn silky behind frosted edges */}
        <circle
          cx="460"
          cy="430"
          r="300"
          fill="none"
          stroke="hsl(var(--foreground) / 0.12)"
          strokeWidth="1"
        />
        <circle
          cx="460"
          cy="430"
          r="430"
          fill="none"
          stroke={`url(#${orbitGradId})`}
          strokeWidth="1.5"
        />
        <circle
          cx="460"
          cy="430"
          r="575"
          fill="none"
          stroke="hsl(var(--foreground) / 0.09)"
          strokeWidth="1"
          strokeDasharray="6 10"
        />
        <circle
          cx="980"
          cy="740"
          r="260"
          fill="none"
          stroke="hsl(var(--primary) / 0.24)"
          strokeWidth="1.25"
        />
        <circle
          cx="980"
          cy="740"
          r="380"
          fill="none"
          stroke="hsl(var(--foreground) / 0.09)"
          strokeWidth="1"
        />

        {/* Crisp glass specular lens highlight orbs (create unmistakable bokeh under frost) */}
        <circle
          cx="735"
          cy="240"
          r="92"
          fill="hsl(var(--primary) / 0.18)"
        />
        <circle
          cx="735"
          cy="240"
          r="92"
          fill="none"
          stroke="hsl(var(--primary) / 0.34)"
          strokeWidth="1"
        />
        <circle
          cx="235"
          cy="685"
          r="76"
          fill="hsl(var(--foreground) / 0.12)"
        />
        <circle
          cx="1040"
          cy="565"
          r="64"
          fill="hsl(var(--foreground) / 0.10)"
        />
        <circle
          cx="1040"
          cy="565"
          r="64"
          fill="none"
          stroke="hsl(var(--foreground) / 0.16)"
          strokeWidth="1"
        />
      </svg>

      {/* 4. Subtle optical film grain — kills gradient banding & adds physical frost texture */}
      <svg className="absolute inset-0 h-full w-full opacity-[0.045] dark:opacity-[0.06] mix-blend-overlay">
        <filter id={grainId}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.82"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#${grainId})`} />
      </svg>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, profile, profileLoading, profileError, fetchProfile } = useAuth();
  const {
    state,
    loading,
    error,
    saving,
    primaryFocusQuest,
    completedFocusToday,
    routineQuests,
    lastMissedQuest,
    completeQuest,
    undoCompletion,
    updateQuest,
    rescheduleQuest,
    reload,
    todayStr,
    serverNowMs,
    completions,
  } = useDashboardDataContext();

  const name = profile?.username || "there";
  const [completeErrorId, setCompleteErrorId] = useState<string | null>(null);
  const [editingQuest, setEditingQuest] = useState<Quest | null>(null);
  const [subState, setSubState] = useState(() => {
    const existing = getSubscriptionState();
    return existing.status === "none" ? startReverseTrial() : existing;
  });
  const shouldReduceMotion = useReducedMotion();

  const entitlements = getEffectiveEntitlements(subState);
  const reverseTrial = entitlements.reverseTrial;
  const showTrialBanner =
    reverseTrial.isReverseTrial &&
    !reverseTrial.isDismissed &&
    (reverseTrial.inReminderWindow || reverseTrial.isExpired || reverseTrial.daysRemaining > 0);

  useEffect(() => {
    if (!profile || loading) return;
    const existingQuests = Array.isArray(state?.quests) ? state.quests.filter(Boolean) : [];
    if (!verifyIsNewAccount(profile, existingQuests).isNewAccount) {
      clearPendingOnboardingStorage();
    }
  }, [profile, loading, state?.quests]);

  const chooseQuest = () => {
    soundEngine.playTap();
    navigate("/quests");
  };

  const handleRecommit = (quest: Quest) => {
    soundEngine.playTap();
    navigate("/quests", {
      state: {
        prefill: {
          title: quest.title,
          priority: quest.priority,
          linkedToGoal: Boolean(quest.linkedToGoal),
          role: getQuestRole(quest),
        },
      },
    });
  };

  const handleComplete = async (questId: string) => {
    setCompleteErrorId(null);
    const questTitle = (state?.quests ?? []).find((q) => q?.id === questId)?.title;
    await executeCompletionWithUndo({
      questId,
      questTitle,
      dayKey: todayStr ?? undefined,
      completeQuest,
      undoCompletion,
      onError: () => setCompleteErrorId(questId),
    });
  };

  const handleRescheduleRoutine = async (questId: string) => {
    soundEngine.playTap();
    const { scheduledFor, error: resErr } = await rescheduleQuest(questId);
    if (resErr) {
      soundEngine.playError();
      toast({
        title: "Cannot reschedule task",
        description: resErr instanceof Error ? resErr.message : "Please try again.",
        variant: "destructive",
      });
    } else if (scheduledFor) {
      toast({
        title: "Routine rescheduled",
        description: `Moved to ${scheduledFor}.`,
      });
    }
  };

  const handleSaveEdit = async (questId: string, updates: EditTaskUpdates): Promise<boolean> => {
    soundEngine.playConfirmation();
    const { error: editErr } = await updateQuest(questId, updates);
    if (editErr) {
      soundEngine.playError();
      toast({
        title: "Could not update task",
        description: editErr instanceof Error ? editErr.message : "Please try again.",
        variant: "destructive",
      });
      return false;
    }
    return true;
  };

  if (profileLoading) {
    return (
      <div className="max-w-[1160px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-3 pb-6 sm:py-7">
        <div className="h-4 w-28 animate-pulse rounded bg-muted" />
        <div className="mt-2 h-8 w-24 animate-pulse rounded bg-muted" />
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
          <div className="lg:col-span-7">
            <div className="rounded-[20px] bg-card p-5 sm:p-7 space-y-6">
              <div className="flex items-center justify-between">
                <div className="h-3.5 w-28 animate-pulse rounded bg-muted" />
                <div className="h-4 w-20 animate-pulse rounded bg-muted" />
              </div>
              <div className="mx-auto w-56 h-36 animate-pulse rounded-t-full bg-muted/50" />
              <div className="space-y-3">
                <div className="h-6 w-3/4 mx-auto animate-pulse rounded bg-muted" />
                <div className="h-12 w-full animate-pulse rounded-full bg-muted" />
              </div>
              <div className="pt-4 border-t border-border/60 space-y-3">
                <div className="h-4 w-48 animate-pulse rounded bg-muted/60" />
                <div className="h-5 w-full animate-pulse rounded-[4px] bg-muted/50" />
              </div>
            </div>
          </div>
          <div className="lg:col-span-5 space-y-6">
            <div className="h-[220px] animate-pulse rounded bg-muted/50" />
            <div className="h-[180px] animate-pulse rounded bg-muted/50" />
          </div>
        </div>
      </div>
    );
  }

  if (profileError || !profile) {
    return (
      <div className="max-w-[1160px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-3 pb-6 sm:py-7">
        <section
          className="rounded-[20px] bg-card p-6 sm:p-7"
          aria-label="Profile unavailable"
        >
          <h2 className="text-[20px] font-semibold tracking-tight text-foreground">
            We couldn&apos;t load your profile.
          </h2>
          <p className="mt-2 text-[15px] text-muted-foreground">
            This is usually temporary. Try again now.
          </p>
          <Button
            size="lg"
            className="mt-5 rounded-[12px] min-h-[44px] px-5 font-medium bg-primary hover:bg-primary-hover text-primary-foreground active:scale-[0.98]"
            onClick={() => user && void fetchProfile(user.id)}
          >
            Try again
          </Button>
        </section>
      </div>
    );
  }

  if (!profile.has_completed_first_launch) {
    return <FirstLaunchState name={name} />;
  }

  if (error) {
    return (
      <div className="max-w-[1160px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-3 pb-6 sm:py-7">
        <section
          className="rounded-[20px] bg-card p-6 sm:p-7"
          aria-label="Progress unavailable"
        >
          <h2 className="text-[20px] font-semibold tracking-tight text-foreground">
            We couldn&apos;t load your progress.
          </h2>
          <p className="mt-2 text-[15px] text-muted-foreground">
            This is usually temporary. Try again now.
          </p>
          <Button
            size="lg"
            className="mt-5 rounded-[12px] min-h-[44px] px-5 font-medium bg-primary hover:bg-primary-hover text-primary-foreground active:scale-[0.98]"
            onClick={() => void reload()}
          >
            Try again
          </Button>
        </section>
      </div>
    );
  }

  const safeQuests = Array.isArray(state?.quests) ? state.quests.filter(Boolean) : [];
  const systemPrefs = loadSystemPreferences();
  const tz = profile?.timezone || "UTC";
  const effectiveTodayStr = todayStr || toLocalDateKey(serverNowMs ?? Date.now(), tz);
  const activeHorizonDays = resolveGoalHorizonDays({
    preferredHorizonDays: systemPrefs?.horizonDays,
    entitlementHorizonDays: entitlements.horizonDays,
    hasProAccess: entitlements.hasProAccess,
  });
  const goalStartDate =
    profile?.primary_goal_start_date ||
    systemPrefs?.goalStartDate ||
    (profile?.created_at ? toLocalDateKey(profile.created_at, tz) : effectiveTodayStr) ||
    undefined;
  const completionEvents = deriveGoalCompletionEvents(safeQuests, completions, profile?.primary_goal);

  let guidance: ReturnType<typeof deriveGuidance> = [];
  try {
    guidance = deriveGuidance(safeQuests, tz, {
      primaryGoal: profile?.primary_goal,
      startDate: goalStartDate ?? null,
      targetDate: profile?.primary_goal_target_date,
      timeWindow: systemPrefs?.timeWindow,
      horizonDays: activeHorizonDays,
      nowMs: serverNowMs ?? undefined,
    });
  } catch (e) {
    console.warn("deriveGuidance error:", e);
  }

  let insights: ReturnType<typeof deriveInsights> = [];
  try {
    insights = deriveInsights(safeQuests);
  } catch (e) {
    console.warn("deriveInsights error:", e);
  }

  const todayDateFormatted = new Date().toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  const completedToday = safeQuests.filter((q) =>
    todayStr ? isQuestResolvedToday(q, todayStr, tz) : q.completed,
  ).length;

  const completedRoutinesToday = safeQuests.filter((q) => {
    if (!todayStr || getQuestRole(q) !== "routine") return false;
    return q.completed && isQuestResolvedToday(q, todayStr, tz);
  });

  const goalStats = deriveGoalStats(safeQuests, profile?.primary_goal);
  const followThroughRate = deriveFollowThroughRate(safeQuests);
  const pace = deriveGoalPace(
    safeQuests,
    profile?.primary_goal_target_date,
    serverNowMs ?? undefined,
    profile?.primary_goal,
    {
      horizonDays: activeHorizonDays,
      timezone: tz,
      startDate: goalStartDate ?? null,
      pausePeriods: profile?.goal_pauses ?? undefined,
      completionEvents,
    },
  );

  const primaryGoal = profile?.primary_goal;
  const resolvedHorizonDays = pace?.targetCycleQuests ?? activeHorizonDays;
  const elapsedDays = pace?.elapsedDays ?? 1;
  const bufferDaysTotal = pace?.bufferDaysTotal ?? Math.max(1, Math.round(resolvedHorizonDays * 0.1));
  const bufferDaysRemaining = pace?.bufferDaysRemaining ?? bufferDaysTotal;
  const horizonExtensionDays = pace?.horizonExtensionDays ?? 0;
  const projectedFinish = pace?.projectedFinishDateFormatted ?? pace?.targetDateFormatted ?? "—";
  const earlyDays =
    pace && pace.isEarlyArrival && pace.daysRemaining > pace.remainingGoalQuests
      ? pace.daysRemaining - pace.remainingGoalQuests
      : 0;
  const isPositiveDelta = Boolean(
    pace && (pace.paceStatus === "complete" || pace.isEarlyArrival || horizonExtensionDays === 0),
  );
  const finishDeltaLabel =
    pace?.paceStatus === "complete"
      ? "Complete"
      : horizonExtensionDays > 0
        ? `+${horizonExtensionDays}d`
        : pace?.isEarlyArrival
          ? earlyDays > 0
            ? `${earlyDays}d early`
            : "Ahead"
          : "On target";

  const activeFocus = primaryFocusQuest;
  const activeRoutines = routineQuests;

  const heroFocusState = activeFocus
    ? { kind: "active" as const, quest: activeFocus }
    : completedFocusToday
      ? { kind: "completed" as const, quest: completedFocusToday }
      : activeRoutines.length > 0 || completedRoutinesToday.length > 0
        ? { kind: "open" as const }
        : completedToday > 0
          ? { kind: "closure" as const, completedToday }
          : { kind: "recovery" as const, lastMissedQuest };

  const activityMap = buildDailyActivityMap(safeQuests, completions, tz);
  const matrixCells = buildActivityMatrix28(activityMap, effectiveTodayStr);

  const bufferSentence = pace
    ? pace.paceStatus === "complete"
      ? "Goal complete."
      : horizonExtensionDays > 0
        ? `Moved ${horizonExtensionDays} ${horizonExtensionDays === 1 ? "day" : "days"} later. One task today holds this date.`
        : bufferDaysRemaining > 0
          ? `${bufferDaysRemaining} of ${bufferDaysTotal} flex days left. One task today holds this date.`
          : "No flex days left. One task today holds this date."
    : null;

  const bufferMentorNote = pace
    ? pace.paceStatus === "complete"
      ? "Goal complete. Review your record on Journey."
      : horizonExtensionDays > 0
        ? "One task today holds your new date."
        : bufferDaysRemaining > 0
          ? "One task today keeps your target date."
          : "No flex days left — act today to hold your date."
    : null;
  const topMentorSignal = bufferMentorNote || guidance[0]?.text || insights[0]?.observation;

  return (
    <div className="relative w-full min-h-[100dvh] overflow-hidden bg-background">
      <DashboardAtmosphere />

      <motion.div
        initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.32, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 max-w-[1160px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-3 pb-10 sm:py-7 isolate"
      >
        <AppTour />

        {/* ── 1. Single Calm Header Row (zero stacked toolbars) ── */}
        <header className="flex items-center justify-between gap-3">
          <p className="font-mono text-[12px] text-muted-foreground tabular-nums">
            {todayDateFormatted}
          </p>

          <div className="flex items-center gap-0.5 shrink-0 -mr-2">
            <Link
              to="/profile/history"
              aria-label="Open task history"
              title="Task history"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[12px] text-muted-foreground hover:text-foreground hover:bg-foreground/[0.06] transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <History className="size-[18px]" aria-hidden="true" />
            </Link>
            <Link
              to="/profile/settings"
              aria-label="Open settings"
              title="Settings"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[12px] text-muted-foreground hover:text-foreground hover:bg-foreground/[0.06] transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Settings className="size-[18px]" aria-hidden="true" />
            </Link>
          </div>
        </header>

        {/* ── 2. Frosted Glass Workspace Grid ── */}
        <div className="mt-4 lg:mt-6 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
          {/* Left: Unified Frosted-Glass Focus & Trajectory Centerpiece */}
          <div className="lg:col-span-7 space-y-4 min-w-0">
            {loading ? (
              <div
                className="rounded-[24px] border border-foreground/[0.14] dark:border-foreground/[0.16] bg-card/55 dark:bg-card/40 backdrop-blur-2xl backdrop-saturate-[160%] shadow-[inset_0_1px_0_0_hsl(var(--card)/0.92),0_20px_50px_-22px_hsl(var(--foreground)/0.16)] dark:shadow-[inset_0_1px_0_0_hsl(var(--foreground)/0.22),0_24px_60px_-20px_hsl(var(--background)/0.9)] p-6 sm:p-7 space-y-6"
                aria-label="Loading dashboard"
              >
                <div className="h-3.5 w-32 animate-pulse rounded bg-foreground/[0.08]" />
                <div className="h-9 w-4/5 animate-pulse rounded bg-foreground/[0.08]" />
                <div className="h-12 w-full animate-pulse rounded-full bg-foreground/[0.08]" />
                <div className="h-[180px] w-full animate-pulse rounded-[16px] bg-foreground/[0.05]" />
              </div>
            ) : (
              <>
                <DashboardHeroCard
                  focusState={heroFocusState}
                  completing={saving}
                  onComplete={(id) => void handleComplete(id)}
                  onEdit={setEditingQuest}
                  onChooseQuest={chooseQuest}
                  onRecommit={handleRecommit}
                  goalLabel={primaryGoal ?? undefined}
                  completedGoalQuests={goalStats.completed}
                  projectedFinish={projectedFinish}
                  finishDeltaLabel={finishDeltaLabel}
                  isPositiveDelta={isPositiveDelta}
                  elapsedDays={elapsedDays}
                  resolvedHorizonDays={resolvedHorizonDays}
                  bufferDaysRemaining={bufferDaysRemaining}
                  bufferDaysTotal={bufferDaysTotal}
                  bufferSentence={bufferSentence}
                  followThroughRate={followThroughRate}
                />
                {completeErrorId && (
                  <div
                    role="alert"
                    className="rounded-[16px] border border-foreground/[0.10] bg-card/65 backdrop-blur-xl pl-4 pr-2 py-2 flex items-center justify-between gap-3 text-[13px] font-medium text-foreground"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                      <span>That didn&apos;t go through.</span>
                    </div>
                    <Button
                      variant="outline"
                      onClick={() => void handleComplete(completeErrorId)}
                      disabled={saving}
                      className="min-h-[44px] px-3.5 rounded-[12px] text-[13px] font-medium shrink-0 active:scale-[0.98] whitespace-nowrap"
                    >
                      Try again
                    </Button>
                  </div>
                )}
              </>
            )}

            {/* Whisper-quiet Frosted Mentor Capsule (non-interruptive) */}
            {topMentorSignal && (
              <aside
                aria-label="Mentor note"
                className="rounded-[22px] border border-foreground/[0.13] dark:border-foreground/[0.16] bg-card/50 dark:bg-card/36 backdrop-blur-2xl backdrop-saturate-[160%] shadow-[inset_0_1px_0_0_hsl(var(--card)/0.9),0_12px_32px_-16px_hsl(var(--foreground)/0.14)] dark:shadow-[inset_0_1px_0_0_hsl(var(--foreground)/0.20),0_16px_38px_-18px_hsl(var(--background)/0.85)] pl-4 pr-1.5 py-1.5 flex items-center justify-between gap-2.5"
              >
                <p className="text-[13px] text-foreground/80 leading-snug line-clamp-2 min-w-0">
                  {topMentorSignal}
                </p>
                <Button
                  asChild
                  variant="ghost"
                  className="min-h-[44px] px-3.5 rounded-full text-[13px] font-medium text-foreground hover:bg-foreground/[0.08] shrink-0 active:scale-[0.98] whitespace-nowrap"
                >
                  <Link to="/mentor">Open mentor</Link>
                </Button>
              </aside>
            )}
          </div>

          {/* Right: Independent Frosted-Glass Modules */}
          <div className="lg:col-span-5 space-y-5 min-w-0">
            <DashboardRoutinesCard
              activeRoutines={activeRoutines}
              completedRoutinesToday={completedRoutinesToday}
              completing={saving}
              onComplete={(id) => void handleComplete(id)}
              onEdit={setEditingQuest}
              onReschedule={(id) => void handleRescheduleRoutine(id)}
            />

            {showTrialBanner && (
              <div
                role="region"
                aria-label="Early Access Pro preview status"
                className={cn(
                  "rounded-[18px] border backdrop-blur-xl pl-4 pr-1 py-1 flex items-center justify-between gap-2 text-[13px]",
                  reverseTrial.inReminderWindow
                    ? "border-primary/30 bg-primary/[0.08] text-foreground"
                    : "border-foreground/[0.08] bg-card/55 text-muted-foreground",
                )}
              >
                <p className="leading-snug min-w-0 py-1.5">
                  {reverseTrial.isExpired ? (
                    !BILLING_LIVE ? (
                      <>
                        <span className="font-semibold text-foreground">Preview ended.</span>{" "}
                        Early access stays free.
                      </>
                    ) : (
                      <>
                        <span className="font-semibold text-foreground">Preview ended.</span>{" "}
                        Free: 1 focus, 5 routines (30d).
                      </>
                    )
                  ) : (
                    <span className="font-semibold text-foreground">
                      {reverseTrial.daysRemaining}d left in preview.
                    </span>
                  )}
                </p>
                <div className="flex items-center shrink-0">
                  <Button
                    asChild
                    variant="ghost"
                    className="min-h-[44px] px-3 rounded-[12px] text-[13px] font-medium text-foreground active:scale-[0.98] whitespace-nowrap"
                  >
                    <Link to="/subscription">
                      {reverseTrial.isExpired && BILLING_LIVE ? "Upgrade" : "Plans"}
                    </Link>
                  </Button>
                  <button
                    type="button"
                    onClick={() => setSubState(dismissTrialBanner())}
                    aria-label="Dismiss preview notice"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center text-muted-foreground hover:text-foreground rounded-[12px] transition-colors cursor-pointer shrink-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            <DashboardActivityCard cells={matrixCells} />
          </div>
        </div>

        <EditTaskDialog
          quest={editingQuest}
          open={Boolean(editingQuest)}
          saving={saving}
          goalLabel={profile?.primary_goal ?? undefined}
          focusAvailable={!activeFocus && !completedFocusToday}
          routineAvailable={activeRoutines.length < MAX_ROUTINE_SLOTS}
          todayStr={todayStr}
          onOpenChange={(open) => {
            if (!open) setEditingQuest(null);
          }}
          onSave={handleSaveEdit}
        />
      </motion.div>
    </div>
  );
}

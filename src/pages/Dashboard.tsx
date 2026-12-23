import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, ChevronRight, History, Settings, Target, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FirstLaunchState } from "@/components/dashboard/FirstLaunchState";
import { AppTour } from "@/components/onboarding/AppTour";
import { RecoveryState } from "@/components/dashboard/RecoveryState";
import { DailyClosureCard } from "@/components/dashboard/DailyClosureCard";
import {
  DashboardFocusCard,
  DashboardFocusCompletedCard,
  DashboardFocusOpenCard,
} from "@/components/dashboard/DashboardFocusCard";
import { DashboardRoutinesCard } from "@/components/dashboard/DashboardRoutinesCard";
import { DashboardTrajectoryCard } from "@/components/dashboard/DashboardTrajectoryCard";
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
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { type Quest, getQuestRole } from "@/types/quest";
import {
  BILLING_LIVE,
  dismissTrialBanner,
  getEffectiveEntitlements,
  getSubscriptionState,
  startReverseTrial,
} from "@/services/monetizationService";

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
  const [completeError, setCompleteError] = useState(false);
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

  // If an already-initialized account logs in while stale pre-auth onboarding data
  // is present on the device, clear it rather than overwriting their account.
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
    setCompleteError(false);
    const questTitle = (state?.quests ?? []).find((q) => q?.id === questId)?.title;
    await executeCompletionWithUndo({
      questId,
      questTitle,
      dayKey: todayStr ?? undefined,
      completeQuest,
      undoCompletion,
      onError: () => setCompleteError(true),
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
        <div className="h-4 w-32 animate-pulse rounded bg-muted" />
        <div className="mt-2 h-8 w-28 animate-pulse rounded bg-muted" />
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-5">
            <div className="h-[196px] animate-pulse rounded-[20px] border border-border bg-card" />
            <div className="h-[240px] animate-pulse rounded-[20px] border border-border bg-card" />
          </div>
          <div className="lg:col-span-5 space-y-5">
            <div className="h-[390px] animate-pulse rounded-[20px] border border-border bg-card" />
            <div className="h-[88px] animate-pulse rounded-[20px] border border-border bg-card" />
          </div>
        </div>
      </div>
    );
  }

  if (profileError || !profile) {
    return (
      <div className="max-w-[1160px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-3 pb-6 sm:py-7">
        <section
          className="rounded-[20px] border border-border bg-card shadow-card p-6 sm:p-7"
          aria-label="Profile unavailable"
        >
          <p className="text-[12px] font-mono text-muted-foreground">Account</p>
          <h2 className="mt-2 text-[20px] font-semibold tracking-tight text-foreground">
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
          className="rounded-[20px] border border-border bg-card shadow-card p-6 sm:p-7"
          aria-label="Progress unavailable"
        >
          <p className="text-[12px] font-mono text-muted-foreground">Dashboard</p>
          <h2 className="mt-2 text-[20px] font-semibold tracking-tight text-foreground">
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
  const isPositiveDelta = Boolean(pace && (pace.paceStatus === "complete" || pace.isEarlyArrival || horizonExtensionDays === 0));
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

  const activityMap = buildDailyActivityMap(safeQuests, completions, tz);
  const matrixCells = buildActivityMatrix28(activityMap, effectiveTodayStr);

  const bufferMentorNote = pace
    ? pace.paceStatus === "complete"
      ? "Goal complete. Review your record on Journey."
      : horizonExtensionDays > 0
        ? "One task today holds your new date."
        : bufferDaysRemaining > 0
          ? "One task today keeps your target date."
          : "No buffer left — act today to hold your date."
    : null;
  const topMentorSignal = bufferMentorNote || guidance[0]?.text || insights[0]?.observation;

  return (
    <div className="relative w-full min-h-full overflow-x-clip">
      {/* Subtle, restrained Top Horizon Wash (token-backed, scrolls with header) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[300px] sm:h-[340px] z-0 bg-[linear-gradient(180deg,hsl(var(--primary)/0.065)_0%,hsl(var(--primary)/0.02)_46%,transparent_100%)] dark:bg-[linear-gradient(180deg,hsl(var(--primary)/0.10)_0%,hsl(var(--primary)/0.03)_48%,transparent_100%)]"
      />

      <motion.div
        initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 max-w-[1160px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-3 pb-6 sm:py-7 isolate"
      >
      <AppTour />

      {/* ── 1. Header (naked utility glyphs, zero greeting clutter) ── */}
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-mono text-muted-foreground tabular-nums">
            {todayDateFormatted}
          </p>
          <h1 className="mt-1 text-[28px] sm:text-[32px] font-bold tracking-tight text-foreground leading-none">
            Today
          </h1>
          {primaryGoal && (
            <p className="mt-2 flex items-center gap-1.5 text-[13px] text-muted-foreground min-w-0">
              <Target className="size-3.5 text-kinetic-ink shrink-0" aria-hidden="true" />
              <span className="truncate">{primaryGoal}</span>
            </p>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0 -mr-2 -mt-1">
          <Link
            to="/profile/history"
            aria-label="Open task history"
            title="Task history"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[12px] text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <History className="size-[18px]" aria-hidden="true" />
          </Link>
          <Link
            to="/profile/settings"
            aria-label="Open settings"
            title="Settings"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[12px] text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Settings className="size-[18px]" aria-hidden="true" />
          </Link>
        </div>
      </header>

      {/* ── Optional Compact Reverse Trial Notice ── */}
      {showTrialBanner && (
        <div
          role="region"
          aria-label="Early Access Pro preview status"
          className={cn(
            "mt-4 rounded-[12px] border pl-4 pr-1 py-1.5 flex items-center justify-between gap-3 text-[13px]",
            reverseTrial.inReminderWindow
              ? "border-primary/40 bg-primary/[0.08] text-foreground"
              : "border-border bg-card text-muted-foreground",
          )}
        >
          <p className="leading-snug min-w-0 py-1">
            {reverseTrial.isExpired ? (
              !BILLING_LIVE ? (
                <>
                  <span className="font-semibold text-foreground">Preview ended.</span>{" "}
                  Early access stays free.{" "}
                  <Link to="/subscription" className="text-kinetic-ink hover:underline font-medium whitespace-nowrap">
                    Plans
                  </Link>
                </>
              ) : (
                <>
                  <span className="font-semibold text-foreground">Preview ended.</span>{" "}
                  Free: 1 focus, 5 routines (30d).{" "}
                  <Link to="/subscription" className="text-kinetic-ink hover:underline font-medium whitespace-nowrap">
                    Upgrade
                  </Link>
                </>
              )
            ) : (
              <>
                <span className="font-semibold text-foreground">
                  {reverseTrial.daysRemaining}d left in preview.
                </span>{" "}
                <Link to="/subscription" className="text-kinetic-ink hover:underline font-medium whitespace-nowrap">
                  Plans
                </Link>
              </>
            )}
          </p>
          <button
            type="button"
            onClick={() => setSubState(dismissTrialBanner())}
            aria-label="Dismiss preview notice"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-muted-foreground hover:text-foreground rounded-[12px] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* ── 2. Main Asymmetric Workspace ── */}
      <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Primary Focus + Supporting Routines */}
        <div className="lg:col-span-7 space-y-5 min-w-0">
          {loading ? (
            <section
              className="rounded-[20px] border border-border bg-card p-5 sm:p-6"
              aria-label="Loading today's focus"
            >
              <div className="h-3 w-24 animate-pulse rounded bg-muted" />
              <div className="mt-4 h-7 w-3/5 animate-pulse rounded bg-muted" />
              <div className="mt-6 h-12 w-full animate-pulse rounded-full bg-muted" />
            </section>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              {activeFocus ? (
                <motion.div
                  key={activeFocus.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={TIS_SPRINGS.settle}
                  className="isolate"
                >
                  <DashboardFocusCard
                    quest={activeFocus}
                    completing={saving}
                    onComplete={() => void handleComplete(activeFocus.id)}
                    onEdit={setEditingQuest}
                    completedGoalQuests={goalStats.completed}
                    horizonDays={resolvedHorizonDays}
                  />
                  {completeError && (
                    <div
                      role="alert"
                      className="mt-3 rounded-[12px] border border-border bg-muted/60 px-3.5 py-2.5 flex items-center gap-2 text-[13px] font-medium text-foreground"
                    >
                      <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                      <span>That didn&apos;t go through. Try again.</span>
                    </div>
                  )}
                </motion.div>
              ) : completedFocusToday ? (
                <DashboardFocusCompletedCard
                  key="focus-completed"
                  quest={completedFocusToday}
                  completedGoalQuests={goalStats.completed}
                  horizonDays={resolvedHorizonDays}
                />
              ) : activeRoutines.length > 0 || completedRoutinesToday.length > 0 ? (
                <DashboardFocusOpenCard
                  key="focus-slot-open"
                  onChooseQuest={chooseQuest}
                />
              ) : completedToday > 0 ? (
                <DailyClosureCard
                  key="daily-closure"
                  completedToday={completedToday}
                  onChooseQuest={chooseQuest}
                />
              ) : (
                <RecoveryState
                  key="recovery-state"
                  onChooseQuest={chooseQuest}
                  lastMissedQuest={lastMissedQuest}
                  onRecommit={handleRecommit}
                />
              )}
            </AnimatePresence>
          )}

          {/* Supporting Routines Card (Tasks widget + ring progress) */}
          <DashboardRoutinesCard
            activeRoutines={activeRoutines}
            completedRoutinesToday={completedRoutinesToday}
            completing={saving}
            onComplete={(id) => void handleComplete(id)}
            onEdit={setEditingQuest}
            onReschedule={(id) => void handleRescheduleRoutine(id)}
          />

          {/* Compact Mentor Note */}
          {topMentorSignal && (
            <aside
              aria-label="Mentor note"
              className="rounded-[20px] border border-border bg-card shadow-card px-5 py-4 flex items-center justify-between gap-4"
            >
              <div className="flex items-stretch gap-3 min-w-0">
                <span className="w-0.5 rounded-full bg-primary shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[12px] font-mono font-medium text-kinetic-ink">
                    Mentor
                  </p>
                  <p className="text-[13px] text-foreground/90 mt-0.5 leading-snug line-clamp-2">
                    {topMentorSignal}
                  </p>
                </div>
              </div>
              <Link
                to="/mentor"
                className="inline-flex items-center gap-1 min-h-[40px] px-3.5 rounded-[12px] bg-secondary hover:bg-secondary/80 text-[13px] font-medium text-foreground shrink-0 active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>Review</span>
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </Link>
            </aside>
          )}
        </div>

        {/* Right Column: Trajectory Instrument Gauge + 28-Day Dot Calendar */}
        <div className="lg:col-span-5 space-y-5 min-w-0">
          <DashboardTrajectoryCard
            projectedFinish={projectedFinish}
            finishDeltaLabel={finishDeltaLabel}
            isPositiveDelta={isPositiveDelta}
            elapsedDays={elapsedDays}
            resolvedHorizonDays={resolvedHorizonDays}
            bufferDaysRemaining={bufferDaysRemaining}
            bufferDaysTotal={bufferDaysTotal}
            followThroughRate={followThroughRate}
          />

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

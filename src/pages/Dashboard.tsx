import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, ChevronRight, History, Settings, Target, X } from "lucide-react";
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
            <div className="rounded-[20px] border border-border bg-card p-5 sm:p-7 space-y-6">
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
          className="rounded-[20px] border border-border bg-card p-6 sm:p-7"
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
          className="rounded-[20px] border border-border bg-card p-6 sm:p-7"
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

        {/* ── 1. Header ── */}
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

        {/* ── 2. ONE HERO CARD (Left) + OPEN CANVAS RAIL (Right) ── */}
        <div className="mt-5 lg:mt-6 grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-start">
          {/* Left: The sole elevated card — Bezel Arc + Focus + Slide-to-Complete + Buffer */}
          <div className="lg:col-span-7 space-y-5 min-w-0">
            {loading ? (
              <section
                className="rounded-[20px] border border-border bg-card p-5 sm:p-7 space-y-6"
                aria-label="Loading dashboard instrument"
              >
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
              </section>
            ) : (
              <>
                <DashboardHeroCard
                  focusState={heroFocusState}
                  completing={saving}
                  onComplete={(id) => void handleComplete(id)}
                  onEdit={setEditingQuest}
                  onChooseQuest={chooseQuest}
                  onRecommit={handleRecommit}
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
                    className="rounded-[12px] border border-border bg-muted/60 pl-3.5 pr-2 py-2 flex items-center justify-between gap-3 text-[13px] font-medium text-foreground"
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

            {/* Open editorial Mentor annotation (no outer box) */}
            {topMentorSignal && (
              <aside
                aria-label="Mentor note"
                className="flex items-center justify-between gap-3 border-l-2 border-primary pl-3.5 py-1"
              >
                <div className="min-w-0">
                  <p className="text-[12px] font-mono font-medium text-kinetic-ink">
                    Mentor
                  </p>
                  <p className="text-[13px] text-foreground/90 mt-0.5 leading-snug line-clamp-2">
                    {topMentorSignal}
                  </p>
                </div>
                <Button
                  asChild
                  variant="ghost"
                  className="min-h-[44px] px-3 rounded-[12px] text-[13px] font-medium text-foreground hover:text-kinetic-ink shrink-0 active:scale-[0.98] whitespace-nowrap"
                >
                  <Link to="/mentor">
                    <span>Open mentor</span>
                    <ChevronRight className="size-3.5 ml-1" aria-hidden="true" />
                  </Link>
                </Button>
              </aside>
            )}
          </div>

          {/* Right: Open canvas rail (zero card boxes — connected by hairlines) */}
          <div className="lg:col-span-5 lg:border-l lg:border-border/50 lg:pl-8 space-y-7 min-w-0">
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
                  "rounded-[12px] border pl-3.5 pr-1 py-1 flex items-center justify-between gap-2 text-[13px]",
                  reverseTrial.inReminderWindow
                    ? "border-primary/40 bg-primary/[0.08] text-foreground"
                    : "border-border bg-card text-muted-foreground",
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
                    className="min-h-[44px] px-3 rounded-[12px] text-[13px] font-medium text-kinetic-ink active:scale-[0.98] whitespace-nowrap"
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

            <div className="border-t border-border/50 pt-6">
              <DashboardActivityCard cells={matrixCells} />
            </div>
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

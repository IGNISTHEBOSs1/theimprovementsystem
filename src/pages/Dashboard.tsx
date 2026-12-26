import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, ChevronRight, History, MessageSquare, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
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
import { triggerHaptic } from "@/lib/haptics";
import { TIS_EASINGS, TIS_SPRINGS } from "@/lib/motion-tokens";
import { type Quest, getQuestRole } from "@/types/quest";
import {
  BILLING_LIVE,
  dismissTrialBanner,
  getEffectiveEntitlements,
  getSubscriptionState,
  startReverseTrial,
} from "@/services/monetizationService";

function getDaysBetweenDateKeys(olderKey: string, newerKey: string): number {
  const a = Date.parse(`${olderKey}T12:00:00Z`);
  const b = Date.parse(`${newerKey}T12:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

function getLocalHourMinute(nowMs: number, timezone: string): { hour: number; minute: number } {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
    }).formatToParts(new Date(nowMs));
    const rawHour = Number(parts.find((p) => p.type === "hour")?.value ?? 12);
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return { hour: rawHour === 24 ? 0 : rawHour, minute };
  } catch {
    const d = new Date(nowMs);
    return { hour: d.getHours(), minute: d.getMinutes() };
  }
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
  const [panelTab, setPanelTab] = useState<"routines" | "record">("routines");
  const [tabDirection, setTabDirection] = useState<1 | -1>(1);
  const switchPanelTab = (next: "routines" | "record") => {
    if (next === panelTab) return;
    setTabDirection(next === "record" ? 1 : -1);
    setPanelTab(next);
    soundEngine.playToggle();
    triggerHaptic("selection");
  };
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
    (reverseTrial.inReminderWindow || reverseTrial.isExpired);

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
      <div className="max-w-[1120px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8">
        <div className="h-4 w-28 animate-pulse rounded bg-muted" />
        <div className="mt-2 h-8 w-24 animate-pulse rounded bg-muted" />
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7">
            <div className="rounded-[20px] bg-card p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between">
                <div className="h-3.5 w-28 animate-pulse rounded bg-muted" />
                <div className="h-4 w-20 animate-pulse rounded bg-muted" />
              </div>
              <div className="mx-auto w-56 h-36 animate-pulse rounded-t-full bg-muted/50" />
              <div className="space-y-4">
                <div className="h-6 w-3/4 mx-auto animate-pulse rounded bg-muted" />
                <div className="h-12 w-full animate-pulse rounded-full bg-muted" />
              </div>
              <div className="pt-6 border-t border-border space-y-4">
                <div className="h-4 w-48 animate-pulse rounded bg-muted/60" />
                <div className="h-5 w-full animate-pulse rounded-[4px] bg-muted/50" />
              </div>
            </div>
          </div>
          <div className="lg:col-span-5 space-y-8">
            <div className="h-[220px] animate-pulse rounded-[20px] bg-muted/50" />
            <div className="h-[180px] animate-pulse rounded-[20px] bg-muted/50" />
          </div>
        </div>
      </div>
    );
  }

  if (profileError || !profile) {
    return (
      <div className="max-w-[1120px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8">
        <section
          className="rounded-[20px] bg-card p-6 sm:p-8"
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
            className="mt-6 rounded-[12px] min-h-[44px] px-6 font-medium bg-primary hover:bg-primary-hover text-primary-foreground active:scale-[0.98]"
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
      <div className="max-w-[1120px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8">
        <section
          className="rounded-[20px] bg-card p-6 sm:p-8"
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
            className="mt-6 rounded-[12px] min-h-[44px] px-6 font-medium bg-primary hover:bg-primary-hover text-primary-foreground active:scale-[0.98]"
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
      ? "Goal done"
      : horizonExtensionDays > 0
        ? `${horizonExtensionDays}d behind`
        : pace?.isEarlyArrival
          ? earlyDays > 0
            ? `${earlyDays}d ahead`
            : "Ahead"
          : "On pace";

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

  // Personalized greeting header (top of scroll, zero accent, zero box)
  const cleanName = profile?.username?.trim() || "";
  let lastCompletionKey: string | null = null;
  for (const [dateKey, entry] of activityMap.entries()) {
    if (entry.count > 0 && dateKey <= effectiveTodayStr) {
      if (!lastCompletionKey || dateKey > lastCompletionKey) {
        lastCompletionKey = dateKey;
      }
    }
  }
  const daysSinceLastCompletion = lastCompletionKey
    ? getDaysBetweenDateKeys(lastCompletionKey, effectiveTodayStr)
    : null;
  const { hour: localHour, minute: localMinute } = getLocalHourMinute(serverNowMs ?? Date.now(), tz);
  const isLateNight = localHour > 21 || (localHour === 21 && localMinute >= 30) || localHour < 4;

  const greetingWord = completedFocusToday
    ? "All set"
    : daysSinceLastCompletion !== null && daysSinceLastCompletion >= 3
      ? "Good to see you"
      : isLateNight
        ? "Winding down"
        : localHour < 12
          ? "Morning"
          : localHour < 17
            ? "Afternoon"
            : "Evening";
  const showDayBadge = Boolean(primaryGoal && pace && elapsedDays > 0);

  const remainingGoalDays =
    pace?.daysRemaining !== undefined
      ? Math.max(0, pace.daysRemaining)
      : Math.max(0, resolvedHorizonDays - goalStats.completed);

  const bufferSentence = pace
    ? pace.paceStatus === "complete"
      ? "Goal done. Nice work."
      : `${goalStats.completed} of ${resolvedHorizonDays} days complete · ${remainingGoalDays} left.`
    : null;

  const bufferMentorNote = pace
    ? pace.paceStatus === "complete"
      ? "Goal done. Check your full progress on Pace."
      : horizonExtensionDays > 0
        ? "One task today keeps your finish date steady."
        : "Keep going — one task today holds your goal date."
    : null;
  const topMentorSignal = bufferMentorNote || guidance[0]?.text || insights[0]?.observation;

  return (
    <div className="w-full min-h-[100dvh] bg-background">
      <motion.div
        initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.32, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-[1120px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8"
      >
        <AppTour />

        {/* ── Personalized Greeting Header (top of scroll, zero box, zero accent) ── */}
        <p
          className="mb-3 flex items-baseline text-[15px] leading-snug text-muted-foreground min-w-0"
          aria-label="Greeting"
        >
          <span className="truncate min-w-0">
            {greetingWord}
            {cleanName && (
              <>
                , <span className="font-medium text-foreground/85">{cleanName}</span>
              </>
            )}
          </span>
          {showDayBadge && (
            <span className="font-mono text-[12px] text-muted-foreground tabular-nums shrink-0 whitespace-nowrap ml-1.5">
              · Day {elapsedDays}
            </span>
          )}
        </p>

        {/* ── Flat Solid Workspace Grid: Hero Focus + Routines / Record ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left: Unboxed radial dial + paired focus task action card */}
          <div className="lg:col-span-7 space-y-4 min-w-0">
            {loading ? (
              <div
                className="rounded-[20px] bg-card p-6 sm:p-8 space-y-6"
                aria-label="Loading dashboard"
              >
                <div className="h-3.5 w-32 animate-pulse rounded bg-muted" />
                <div className="h-9 w-4/5 animate-pulse rounded bg-muted" />
                <div className="h-12 w-full animate-pulse rounded-full bg-muted" />
                <div className="h-1.5 w-full animate-pulse rounded-full bg-muted" />
                <div className="h-16 w-full animate-pulse rounded-[16px] bg-muted/70" />
              </div>
            ) : (
              <>
                <DashboardHeroCard
                  focusState={heroFocusState}
                  completing={saving}
                  onComplete={(id) => void handleComplete(id)}
                  onChooseQuest={chooseQuest}
                  onRecommit={handleRecommit}
                  goalLabel={primaryGoal ?? undefined}
                  completedGoalQuests={goalStats.completed}
                  projectedFinish={projectedFinish}
                  finishDeltaLabel={finishDeltaLabel}
                  isPositiveDelta={isPositiveDelta}
                  elapsedDays={elapsedDays}
                  daysRemaining={pace?.daysRemaining}
                  resolvedHorizonDays={resolvedHorizonDays}
                  bufferDaysRemaining={bufferDaysRemaining}
                  bufferDaysTotal={bufferDaysTotal}
                  bufferSentence={bufferSentence}
                  followThroughRate={followThroughRate}
                />
                {completeErrorId && (
                  <div
                    role="alert"
                    className="rounded-[20px] border border-border bg-card pl-4 pr-2 py-2 flex items-center justify-between gap-4 text-[14px] font-medium text-foreground"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                      <span>That didn&apos;t go through.</span>
                    </div>
                    <Button
                      variant="outline"
                      onClick={() => void handleComplete(completeErrorId)}
                      disabled={saving}
                      className="min-h-[44px] px-4 rounded-[12px] text-[13px] font-medium shrink-0 active:scale-[0.98] whitespace-nowrap"
                    >
                      Try again
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Right: Separated gliding pill switch Routines | Record */}
          <div className="lg:col-span-5 pt-6 border-t border-border lg:pt-0 lg:border-t-0 space-y-6 min-w-0">
            <div
              role="tablist"
              aria-label="Dashboard sections"
              className="relative grid grid-cols-2 rounded-full bg-muted p-1 isolate"
            >
              {(["routines", "record"] as const).map((tab) => {
                const active = panelTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchPanelTab(tab)}
                    className={cn(
                      "relative z-10 min-h-[44px] rounded-full px-4 text-[14px] font-medium transition-colors duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "text-foreground font-semibold"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="dashboard-panel-pill"
                        aria-hidden="true"
                        transition={
                          shouldReduceMotion
                            ? { duration: 0 }
                            : TIS_SPRINGS.settle
                        }
                        className="absolute inset-0 rounded-full bg-card border border-border -z-10"
                      />
                    )}
                    <span>{tab === "routines" ? "Routines" : "Record"}</span>
                  </button>
                );
              })}
            </div>

            <div className="overflow-hidden">
              <AnimatePresence mode="wait" initial={false} custom={tabDirection}>
                {panelTab === "routines" ? (
                  <motion.div
                    key="routines"
                    role="tabpanel"
                    aria-label="Routines"
                    custom={tabDirection}
                    initial={
                      shouldReduceMotion
                        ? { opacity: 0 }
                        : { opacity: 0, x: tabDirection * 28 }
                    }
                    animate={{ opacity: 1, x: 0 }}
                    exit={
                      shouldReduceMotion
                        ? { opacity: 0 }
                        : { opacity: 0, x: tabDirection * -28 }
                    }
                    transition={
                      shouldReduceMotion
                        ? { duration: 0 }
                        : { duration: 0.22, ease: TIS_EASINGS.exitDecel }
                    }
                    className="space-y-6"
                  >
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
                          "rounded-[20px] border pl-4 pr-2 py-2 flex items-center justify-between gap-2 text-[13px]",
                          reverseTrial.inReminderWindow
                            ? "border-primary/40 bg-card text-foreground"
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
                  </motion.div>
                ) : (
                  <motion.div
                    key="record"
                    role="tabpanel"
                    aria-label="Record"
                    custom={tabDirection}
                    initial={
                      shouldReduceMotion
                        ? { opacity: 0 }
                        : { opacity: 0, x: tabDirection * 28 }
                    }
                    animate={{ opacity: 1, x: 0 }}
                    exit={
                      shouldReduceMotion
                        ? { opacity: 0 }
                        : { opacity: 0, x: tabDirection * -28 }
                    }
                    transition={
                      shouldReduceMotion
                        ? { duration: 0 }
                        : { duration: 0.22, ease: TIS_EASINGS.exitDecel }
                    }
                    className="space-y-6"
                  >
                    <DashboardActivityCard cells={matrixCells} />

                    <div className="divide-y divide-border border-t border-border">
                      <Link
                        to="/mentor"
                        className="min-h-[64px] py-3 flex items-center justify-between gap-4 hover:opacity-85 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-[12px]"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <MessageSquare className="size-5 text-muted-foreground shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="text-[15px] font-medium text-foreground leading-snug">
                              Guide
                            </p>
                            <p className="text-[13px] text-muted-foreground truncate mt-0.5">
                              {topMentorSignal || "Patterns from your recent tasks."}
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
                      </Link>

                      <Link
                        to="/profile/history"
                        className="min-h-[64px] py-3 flex items-center justify-between gap-4 hover:opacity-85 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-[12px]"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <History className="size-5 text-muted-foreground shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="text-[15px] font-medium text-foreground leading-snug">
                              Task history
                            </p>
                            <p className="text-[13px] text-muted-foreground truncate mt-0.5">
                              Completed focus and routines
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
                      </Link>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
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

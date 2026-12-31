import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, ChevronRight, History, Loader2, MessageSquare, RotateCcw, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";
import { FirstLaunchState } from "@/components/dashboard/FirstLaunchState";
import { AppTour, hasAnyCompletedOrActiveProgress } from "@/components/onboarding/AppTour";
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
import {
  executeCompletionWithUndo,
  showRescheduleUndoNotification,
} from "@/lib/completionUndoToast";
import { formatScheduleDayHuman } from "@/lib/schedulePresets";
import { getStarterRoutinesForGoal } from "@/lib/goalDomain";
import { deriveGuideFeed } from "@/lib/guidance";
import {
  GUIDE_FEEDBACK_UPDATED_EVENT,
  getActiveDismissalFilters,
  readGuideFeedback,
} from "@/lib/guideFeedback";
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
    commitToTodaysQuest,
    updateQuest,
    rescheduleQuest,
    reload,
    todayStr,
    todayWeekday,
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
  const [guideRevision, setGuideRevision] = useState(0);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    const syncGuide = () => setGuideRevision((r) => r + 1);
    window.addEventListener(GUIDE_FEEDBACK_UPDATED_EVENT, syncGuide);
    window.addEventListener("kinetic:preferences-updated", syncGuide);
    window.addEventListener("storage", syncGuide);
    return () => {
      window.removeEventListener(GUIDE_FEEDBACK_UPDATED_EVENT, syncGuide);
      window.removeEventListener("kinetic:preferences-updated", syncGuide);
      window.removeEventListener("storage", syncGuide);
    };
  }, []);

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
    const targetQuest = (state?.quests ?? []).find((q) => q?.id === questId);
    const { scheduledFor, error: resErr } = await rescheduleQuest(questId);
    if (resErr) {
      soundEngine.playError();
      toast({
        title: "Cannot reschedule task",
        description: resErr instanceof Error ? resErr.message : "Please try again.",
        variant: "destructive",
      });
    } else if (scheduledFor) {
      showRescheduleUndoNotification({
        questTitle: targetQuest?.title,
        destinationLabel: formatScheduleDayHuman(scheduledFor, effectiveTodayStr),
        onUndo: async () => {
          const undoRes = await rescheduleQuest(questId, effectiveTodayStr);
          if (undoRes?.error) {
            toast({
              title: "Could not move back to Today",
              description: undoRes.error instanceof Error ? undoRes.error.message : "Please try again.",
              variant: "destructive",
            });
          }
        },
      });
    }
  };

  const handleQuickSetFocus = async (title: string, linkedToGoal: boolean) => {
    soundEngine.playConfirmation();
    triggerHaptic("success");
    const { error: commitErr } = await commitToTodaysQuest(
      title,
      linkedToGoal,
      "Once",
      [],
      "Essential",
      linkedToGoal ? profile?.primary_goal ?? undefined : undefined,
      "focus",
    );
    if (commitErr) {
      soundEngine.playError();
      toast({
        title: "Could not set focus",
        description: commitErr instanceof Error ? commitErr.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleQuickAddRoutine = async (title: string) => {
    soundEngine.playConfirmation();
    triggerHaptic("success");
    const { error: commitErr } = await commitToTodaysQuest(
      title,
      Boolean(profile?.primary_goal),
      "Daily",
      [],
      "Important",
      profile?.primary_goal ?? undefined,
      "routine",
    );
    if (commitErr) {
      soundEngine.playError();
      toast({
        title: "Could not add routine",
        description: commitErr instanceof Error ? commitErr.message : "Please try again.",
        variant: "destructive",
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
      <div
        className="min-h-[64dvh] w-full px-5 flex items-center justify-center"
        role="status"
        aria-busy="true"
        aria-label="Loading Home"
      >
        <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">Loading Home</span>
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

  // Read guideRevision so guideFeedback changes trigger fresh feed derivation
  void guideRevision;
  const effectiveNowMs = serverNowMs ?? Date.now();
  const guideFeedback = readGuideFeedback(user?.id);
  const guideDismissals = getActiveDismissalFilters(guideFeedback, effectiveNowMs);

  let guideFeed: ReturnType<typeof deriveGuideFeed> | null = null;
  try {
    guideFeed = deriveGuideFeed(safeQuests, tz, {
      primaryGoal: profile?.primary_goal,
      startDate: goalStartDate ?? null,
      targetDate: profile?.primary_goal_target_date,
      timeWindow: systemPrefs?.timeWindow,
      horizonDays: activeHorizonDays,
      timezone: tz,
      todayStr: effectiveTodayStr,
      nowMs: effectiveNowMs,
      completions,
      pausePeriods: profile?.goal_pauses ?? undefined,
      ignoredRanges: guideFeedback.ignoredStretches,
      dismissedIds: guideDismissals.dismissedIds,
      dismissedFingerprints: guideDismissals.dismissedFingerprints,
    });
  } catch (e) {
    console.warn("deriveGuideFeed error:", e);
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
        ? `+${horizonExtensionDays}d shifted`
        : pace?.isEarlyArrival
          ? earlyDays > 0
            ? `${earlyDays}d ahead`
            : "Ahead"
          : "On pace";

  const activeFocus = primaryFocusQuest;
  const activeRoutines = routineQuests;
  const lastCompletedFocus = safeQuests
    .filter((q) => getQuestRole(q) === "focus" && q.completed)
    .sort((a, b) => (b.resolvedAt ?? b.createdAt ?? "").localeCompare(a.resolvedAt ?? a.createdAt ?? ""))[0];
  const quickFocusSuggestion =
    lastMissedQuest && !lastMissedQuest.seriesId
      ? { title: lastMissedQuest.title, quest: lastMissedQuest, kind: "recommit" as const }
      : lastCompletedFocus
        ? { title: lastCompletedFocus.title, quest: lastCompletedFocus, kind: "repeat" as const }
        : null;
  const starterRoutines = getStarterRoutinesForGoal(primaryGoal);
  const deferredRoutinesCount = safeQuests.filter(
    (q) =>
      getQuestRole(q) === "routine" &&
      !q.completed &&
      !q.failed &&
      Boolean(q.scheduledFor && q.scheduledFor > effectiveTodayStr),
  ).length;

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

  const completedGoalDays = pace?.completedGoalQuests ?? goalStats.completed;
  const remainingGoalDays =
    pace?.daysRemaining !== undefined
      ? Math.max(0, pace.daysRemaining)
      : Math.max(0, resolvedHorizonDays - completedGoalDays);

  const bufferSentence = pace
    ? pace.paceStatus === "complete"
      ? "Goal done. Nice work."
      : `${completedGoalDays} of ${resolvedHorizonDays} days complete · ${remainingGoalDays} left.`
    : null;

  const bufferMentorNote = pace
    ? pace.paceStatus === "complete"
      ? "Goal done. Check your full progress on Pace."
      : horizonExtensionDays > 0
        ? "One task today keeps your finish date steady."
        : "Keep going — one task today holds your goal date."
    : null;
  const topMentorSignal =
    guideFeed?.hero?.observation ||
    bufferMentorNote ||
    "Patterns from your recent tasks.";

  return (
    <div className="w-full min-h-[100dvh] bg-background">
      <motion.div
        initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.32, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-[1120px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8"
      >
        {/* ── Personalized Greeting Header (top of scroll, zero box, zero accent) ── */}
        <p
          className="mb-4 flex items-baseline text-[19px] sm:text-[21px] leading-[1.3] font-medium tracking-[-0.015em] text-muted-foreground min-w-0"
          aria-label="Greeting"
        >
          <span className="truncate min-w-0">
            {greetingWord}
            {cleanName && (
              <>
                , <span className="font-semibold text-foreground/95">{cleanName}</span>
              </>
            )}
          </span>
          {showDayBadge && (
            <span className="font-mono text-[13px] font-normal text-muted-foreground tabular-nums shrink-0 whitespace-nowrap ml-2">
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
                className="min-h-[46dvh] w-full flex items-center justify-center py-8"
                role="status"
                aria-busy="true"
                aria-label="Loading Home"
              >
                <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
                <span className="sr-only">Loading Home</span>
              </div>
            ) : (
              <>
                <DashboardHeroCard
                  focusState={heroFocusState}
                  completing={saving}
                  onComplete={(id) => void handleComplete(id)}
                  onChooseQuest={chooseQuest}
                  onRecommit={handleRecommit}
                  onQuickSetFocus={(title, linked) => void handleQuickSetFocus(title, linked)}
                  quickFocusSuggestion={quickFocusSuggestion}
                  goalLabel={primaryGoal ?? undefined}
                  completedGoalQuests={completedGoalDays}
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
                    className="rounded-[20px] border border-border bg-card pl-4 pr-2 py-2 flex items-center justify-between gap-4 text-body-sm font-medium text-foreground"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                      <span>That didn&apos;t go through.</span>
                    </div>
                    <Button
                      variant="outline"
                      onClick={() => void handleComplete(completeErrorId)}
                      disabled={saving}
                      className="min-h-[44px] px-4 rounded-[12px] text-btn-sm font-medium gap-1.5 shrink-0 active:scale-[0.98] whitespace-nowrap"
                    >
                      <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
                      <span>Try again</span>
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Right: Separated gliding pill switch Routines | Record */}
          <div className="lg:col-span-5 pt-6 border-t border-border lg:pt-0 lg:border-t-0 space-y-6 min-w-0">
            <SegmentedControl
              layoutId="dashboard-panel-pill"
              ariaLabel="Dashboard sections"
              value={panelTab}
              onChange={switchPanelTab}
              options={[
                { value: "routines", label: "Routines" },
                { value: "record", label: "Record" },
              ]}
            />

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
                      deferredCount={deferredRoutinesCount}
                      starterRoutines={starterRoutines}
                      completing={saving}
                      onComplete={(id) => void handleComplete(id)}
                      onEdit={setEditingQuest}
                      onReschedule={(id) => void handleRescheduleRoutine(id)}
                      onQuickAddRoutine={(title) => void handleQuickAddRoutine(title)}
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
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="min-h-[44px] px-3.5 rounded-[12px] text-[13px] font-medium gap-1 active:scale-[0.98] whitespace-nowrap"
                          >
                            <Link to="/subscription">
                              <span>{reverseTrial.isExpired && BILLING_LIVE ? "Upgrade" : "Plans"}</span>
                              <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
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

                    <div className="rounded-[20px] border border-border bg-card divide-y divide-border overflow-hidden">
                      <Link
                        to="/mentor"
                        className="min-h-[64px] px-4 py-3 flex items-center justify-between gap-4 hover:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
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
                        className="min-h-[64px] px-4 py-3 flex items-center justify-between gap-4 hover:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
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
          todayWeekday={todayWeekday ?? undefined}
          todayStr={todayStr}
          onOpenChange={(open) => {
            if (!open) setEditingQuest(null);
          }}
          onSave={handleSaveEdit}
        />

        {!loading && (
          <AppTour
            userId={user?.id}
            horizonDays={resolvedHorizonDays}
            bufferDaysTotal={bufferDaysTotal}
            focusTitle={activeFocus?.title ?? completedFocusToday?.title ?? null}
            focusCompletedToday={Boolean(completedFocusToday)}
            routineCount={activeRoutines.length + completedRoutinesToday.length}
            hasAnyProgress={hasAnyCompletedOrActiveProgress(safeQuests)}
            onEnsureRoutinesTab={() => setPanelTab("routines")}
          />
        )}
      </motion.div>
    </div>
  );
}

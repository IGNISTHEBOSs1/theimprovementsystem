import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FirstLaunchState } from "@/components/dashboard/FirstLaunchState";
import { EditTaskDialog, type EditTaskUpdates } from "@/components/quests/EditTaskDialog";
import { useAuth } from "@/hooks/useAuth";
import {
  addDaysToDateStr,
  countReservedSlots,
  isQuestResolvedToday,
  MAX_ROUTINE_SLOTS,
  occupiesActiveSlot,
} from "@/hooks/useDashboardData";
import { deriveGoalCompletionEvents } from "@/lib/completionsSync";
import { executeCompletionWithUndo } from "@/lib/completionUndoToast";
import { deriveGuidance, type GuidanceMessage } from "@/lib/guidance";
import { getTimeWindowMeta, loadSystemPreferences } from "@/lib/onboardingPreferences";
import { comparePriorityThenCreatedAt } from "@/lib/priority";
import { toServerLocalDate } from "@/lib/serverTime";
import {
  deriveGoalPace,
  deriveJourneyPaceDetails,
  deriveWeeklyCadence,
  resolveGoalHorizonDays,
  toLocalDateKey,
  type GoalPaceResult,
} from "@/lib/trajectory";
import { useDashboardDataContext } from "@/providers/DashboardDataProvider";
import {
  BILLING_LIVE,
  getEffectiveEntitlements,
  getSubscriptionState,
} from "@/services/monetizationService";
import { getQuestRole, type Quest } from "@/types/quest";

const SAFE_GUIDANCE_IDS = new Set([
  "early-baseline",
  "reentry-cadence",
  "repeated-commitment",
]);

const CONTAINER_CLASSES =
  "w-full max-w-[720px] xl:max-w-[1040px] mx-auto " +
  "pl-[max(1.25rem,env(safe-area-inset-left,0px))] pr-[max(1.25rem,env(safe-area-inset-right,0px))] " +
  "sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))] " +
  "lg:pl-[max(2rem,env(safe-area-inset-left,0px))] lg:pr-[max(2rem,env(safe-area-inset-right,0px))] " +
  "pt-5 lg:pt-8 pb-8 lg:pb-12";

function formatHeaderDate(dateKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return dateKey;
  const noonUtc = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0),
  );
  return noonUtc.toLocaleDateString(undefined, {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function getWeekdayFromDateKey(dateKey: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return 0;
  return new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0),
  ).getUTCDay();
}

function formatCadenceDayLabel(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return dateStr;
  const noonUtc = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0),
  );
  return noonUtc.toLocaleDateString(undefined, {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function derivePaceNote(pace: GoalPaceResult | null): GuidanceMessage | null {
  if (!pace || pace.remainingGoalQuests === 0) return null;
  if (pace.bufferDaysRemaining <= 0 && pace.horizonExtensionDays > 0) {
    const ext = pace.horizonExtensionDays;
    return {
      id: "buffer-margin",
      text: `All ${pace.bufferDaysTotal} flex days are used; target extended +${ext} ${ext === 1 ? "day" : "days"}.`,
      nextStep: "Complete one goal step today to hold your finish date steady.",
      strength: 0.9,
    };
  }
  if (pace.usingBuffer && pace.bufferDaysRemaining <= Math.max(1, Math.floor(pace.bufferDaysTotal / 2))) {
    return {
      id: "buffer-margin",
      text: `${pace.bufferDaysRemaining} of ${pace.bufferDaysTotal} flex days remain.`,
      nextStep: "Focus on one goal step today before spending extra buffer.",
      strength: 0.75,
    };
  }
  return null;
}

function DashboardSkeleton() {
  return (
    <div className={CONTAINER_CLASSES} aria-busy="true">
      <p className="sr-only" role="status">
        Loading dashboard…
      </p>
      <header className="flex items-baseline justify-between gap-4 pb-6 border-b border-border" aria-hidden="true">
        <div className="h-5 w-44 bg-muted" />
        <div className="h-4 w-20 bg-muted" />
      </header>

      <div className="mt-8 grid grid-cols-1 gap-10 xl:grid-cols-[minmax(0,1fr)_320px] xl:gap-12 xl:items-start">
        <div className="min-w-0 space-y-10">
          <section aria-label="Loading primary focus" className="space-y-3">
            <div className="h-3.5 w-24 bg-muted" />
            <div className="h-7 w-4/5 bg-muted" />
            <div className="h-4 w-1/3 bg-muted" />
            <div className="flex gap-2 pt-2">
              <div className="h-12 w-32 bg-muted" />
              <div className="h-12 w-20 bg-muted" />
            </div>
          </section>

          <section aria-label="Loading routines" className="space-y-3">
            <div className="flex items-baseline justify-between gap-4">
              <div className="h-3.5 w-28 bg-muted" />
              <div className="h-4 w-16 bg-muted" />
            </div>
            <div className="border-y border-border divide-y divide-border">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="flex items-center gap-3 py-4">
                  <div className="h-5 w-5 shrink-0 bg-muted" />
                  <div className="h-4 flex-1 max-w-[260px] bg-muted" />
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="min-w-0 space-y-4 border-t border-border pt-10 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-8">
          <div className="h-3.5 w-24 bg-muted" />
          <div className="h-5 w-3/4 bg-muted" />
          <div className="h-6 w-36 bg-muted mt-2" />
          <div className="h-2 w-full bg-muted mt-2" />
          <div className="h-4 w-1/2 bg-muted" />
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user, profile, profileLoading, profileError, fetchProfile } = useAuth();
  const {
    state,
    loading,
    error,
    saving,
    todayStr,
    serverNowMs,
    completions,
    completeQuest,
    undoCompletion,
    updateQuest,
    rescheduleQuest,
    reload,
  } = useDashboardDataContext();

  const [prefRevision, setPrefRevision] = useState(0);
  const [editingQuest, setEditingQuest] = useState<Quest | null>(null);
  const [pendingQuestId, setPendingQuestId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const handlePrefsUpdated = () => setPrefRevision((rev) => rev + 1);
    window.addEventListener("kinetic:preferences-updated", handlePrefsUpdated);
    return () => window.removeEventListener("kinetic:preferences-updated", handlePrefsUpdated);
  }, []);

  const systemPrefs = useMemo(() => {
    void prefRevision;
    return loadSystemPreferences();
  }, [prefRevision]);

  const entitlements = useMemo(() => {
    void prefRevision;
    return getEffectiveEntitlements(getSubscriptionState());
  }, [prefRevision]);

  const tz = profile?.timezone || "UTC";
  const isOfflineDateFallback = todayStr === null;
  const effectiveTodayStr = useMemo(() => {
    if (todayStr) return todayStr;
    try {
      return toLocalDateKey(new Date(), tz);
    } catch {
      return toServerLocalDate(new Date(), "UTC").dateStr;
    }
  }, [todayStr, tz]);

  const todayWeekday = useMemo(
    () => getWeekdayFromDateKey(effectiveTodayStr),
    [effectiveTodayStr],
  );

  const safeQuests = useMemo(
    () => (Array.isArray(state?.quests) ? state.quests.filter(Boolean) : []),
    [state?.quests],
  );

  const primaryGoal = profile?.primary_goal?.trim() || null;

  const activeItems = useMemo(
    () =>
      safeQuests
        .filter((q) => occupiesActiveSlot(q, effectiveTodayStr, tz))
        .sort(comparePriorityThenCreatedAt),
    [safeQuests, effectiveTodayStr, tz],
  );

  const primaryFocusQuest = useMemo(
    () => activeItems.find((q) => getQuestRole(q) === "focus") ?? null,
    [activeItems],
  );

  const activeRoutines = useMemo(
    () => activeItems.filter((q) => getQuestRole(q) === "routine"),
    [activeItems],
  );

  const completedFocusToday = useMemo(() => {
    const matches = safeQuests.filter(
      (q) =>
        getQuestRole(q) === "focus" &&
        q.completed &&
        isQuestResolvedToday(q, effectiveTodayStr, tz),
    );
    if (matches.length <= 1) return matches[0] ?? null;
    return [...matches].sort((a, b) =>
      (b.resolvedAt ?? b.createdAt ?? "").localeCompare(a.resolvedAt ?? a.createdAt ?? ""),
    )[0];
  }, [safeQuests, effectiveTodayStr, tz]);

  const completedRoutinesToday = useMemo(
    () =>
      safeQuests
        .filter(
          (q) =>
            getQuestRole(q) === "routine" &&
            q.completed &&
            isQuestResolvedToday(q, effectiveTodayStr, tz),
        )
        .sort(comparePriorityThenCreatedAt),
    [safeQuests, effectiveTodayStr, tz],
  );

  const effectiveNowMs = useMemo(() => {
    if (typeof serverNowMs === "number" && Number.isFinite(serverNowMs)) {
      return serverNowMs;
    }
    return Date.now();
  }, [serverNowMs]);

  const horizonDays = useMemo(
    () =>
      resolveGoalHorizonDays({
        preferredHorizonDays: systemPrefs?.horizonDays,
        entitlementHorizonDays: entitlements.horizonDays,
        hasProAccess: entitlements.hasProAccess,
      }),
    [systemPrefs?.horizonDays, entitlements.horizonDays, entitlements.hasProAccess],
  );

  const goalStartDate = useMemo(() => {
    if (profile?.primary_goal_start_date) return profile.primary_goal_start_date;
    if (systemPrefs?.goalStartDate) return systemPrefs.goalStartDate;
    if (profile?.created_at) {
      try {
        return toLocalDateKey(profile.created_at, tz);
      } catch {
        return null;
      }
    }
    return null;
  }, [profile?.primary_goal_start_date, profile?.created_at, systemPrefs?.goalStartDate, tz]);

  const goalTargetDate =
    profile?.primary_goal_target_date ?? systemPrefs?.goalTargetDate ?? null;

  const pausePeriods = useMemo(
    () => (Array.isArray(profile?.goal_pauses) ? profile.goal_pauses : []),
    [profile?.goal_pauses],
  );

  const completionEvents = useMemo(
    () => deriveGoalCompletionEvents(safeQuests, completions, primaryGoal),
    [safeQuests, completions, primaryGoal],
  );

  const pace = useMemo(() => {
    if (!primaryGoal) return null;
    return deriveGoalPace(safeQuests, goalTargetDate, effectiveNowMs, primaryGoal, {
      horizonDays,
      timezone: tz,
      startDate: goalStartDate,
      pausePeriods,
      completionEvents,
    });
  }, [
    primaryGoal,
    safeQuests,
    goalTargetDate,
    effectiveNowMs,
    horizonDays,
    tz,
    goalStartDate,
    pausePeriods,
    completionEvents,
  ]);

  const paceDetails = useMemo(() => deriveJourneyPaceDetails(pace), [pace]);

  const weeklyCadence = useMemo(
    () => deriveWeeklyCadence(safeQuests, effectiveTodayStr, tz),
    [safeQuests, effectiveTodayStr, tz],
  );

  const activePauseToday = useMemo(
    () =>
      pausePeriods.find(
        (p) =>
          typeof p?.startDate === "string" &&
          typeof p?.endDate === "string" &&
          p.startDate.length > 0 &&
          p.endDate.length > 0 &&
          effectiveTodayStr >= p.startDate &&
          effectiveTodayStr <= p.endDate,
      ) ?? null,
    [pausePeriods, effectiveTodayStr],
  );

  const hasActiveToday = Boolean(primaryFocusQuest) || activeRoutines.length > 0;
  const resolvedCount = useMemo(
    () => safeQuests.filter((q) => q.completed).length,
    [safeQuests],
  );

  const mentorMessage = useMemo<GuidanceMessage | null>(() => {
    const raw = deriveGuidance(safeQuests, tz, {
      primaryGoal,
      startDate: goalStartDate,
      targetDate: goalTargetDate,
      timeWindow: systemPrefs?.timeWindow ?? null,
      horizonDays,
      timezone: tz,
      nowMs: effectiveNowMs,
    });

    const cycleDays = pace?.targetCycleQuests ?? horizonDays;
    const candidates: GuidanceMessage[] = [];

    for (const msg of raw) {
      if (!SAFE_GUIDANCE_IDS.has(msg.id)) continue;

      if (msg.id === "early-baseline") {
        // guidance.ts counts expired/future unresolved quests as "active"; never
        // claim today's focus/routines are ready when today differs or is empty.
        const hasStaleOpenQuests = safeQuests.some(
          (q) => !q.completed && !occupiesActiveSlot(q, effectiveTodayStr, tz),
        );
        if (resolvedCount === 0 && (!hasActiveToday || hasStaleOpenQuests)) continue;

        let text = msg.text;
        let nextStep = msg.nextStep;

        // Avoid redundant "X of your first X" phrasing caused by failed: false hydration.
        const tautologyMatch = /^You've finished (\d+) of your first (\1) tasks\.$/.exec(text);
        if (tautologyMatch) {
          const n = Number(tautologyMatch[1]);
          text = `You've logged ${n} ${n === 1 ? "task" : "tasks"} so far.`;
        }

        // guidance.ts hardcodes "90-day record"; align with the active horizon.
        if (nextStep && cycleDays !== 90) {
          nextStep = nextStep.replace(/\b90-day record\b/, `${cycleDays}-day record`);
        }

        candidates.push({ ...msg, text, nextStep });
        continue;
      }

      candidates.push(msg);
    }

    const paceNote = derivePaceNote(pace);
    if (paceNote) {
      candidates.push(paceNote);
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.strength - a.strength);
    return candidates[0];
  }, [
    safeQuests,
    tz,
    primaryGoal,
    goalStartDate,
    goalTargetDate,
    systemPrefs?.timeWindow,
    horizonDays,
    effectiveNowMs,
    effectiveTodayStr,
    pace,
    hasActiveToday,
    resolvedCount,
  ]);

  const handleComplete = useCallback(
    async (quest: Quest) => {
      if (pendingQuestId || saving) return;
      setActionError(null);
      setPendingQuestId(quest.id);
      try {
        await executeCompletionWithUndo({
          questId: quest.id,
          questTitle: quest.title,
          dayKey: effectiveTodayStr,
          completeQuest,
          undoCompletion,
          onError: (err) => {
            setActionError(err instanceof Error ? err.message : "Could not complete task.");
          },
        });
      } catch (err) {
        setActionError(err instanceof Error ? err.message : "Could not complete task.");
      } finally {
        setPendingQuestId(null);
      }
    },
    [pendingQuestId, saving, effectiveTodayStr, completeQuest, undoCompletion],
  );

  const handleUndo = useCallback(
    async (quest: Quest) => {
      if (pendingQuestId || saving) return;
      setActionError(null);
      setPendingQuestId(quest.id);
      try {
        const res = await undoCompletion(quest.id, effectiveTodayStr);
        if (res?.error) {
          setActionError(res.error instanceof Error ? res.error.message : "Could not undo task.");
        }
      } catch (err) {
        setActionError(err instanceof Error ? err.message : "Could not undo task.");
      } finally {
        setPendingQuestId(null);
      }
    },
    [pendingQuestId, saving, undoCompletion, effectiveTodayStr],
  );

  const handleRescheduleTomorrow = useCallback(
    async (quest: Quest) => {
      if (pendingQuestId || saving) return;
      setActionError(null);
      setPendingQuestId(quest.id);
      try {
        const tomorrowDateStr = addDaysToDateStr(effectiveTodayStr, 1);
        const res = await rescheduleQuest(quest.id, tomorrowDateStr);
        if (res?.error) {
          setActionError(res.error instanceof Error ? res.error.message : "Could not reschedule task.");
        }
      } catch (err) {
        setActionError(err instanceof Error ? err.message : "Could not reschedule task.");
      } finally {
        setPendingQuestId(null);
      }
    },
    [pendingQuestId, saving, effectiveTodayStr, rescheduleQuest],
  );

  const handleSaveEdit = useCallback(
    async (questId: string, updates: EditTaskUpdates): Promise<boolean> => {
      setActionError(null);
      try {
        const res = await updateQuest(questId, updates);
        if (res?.error) {
          setActionError(res.error instanceof Error ? res.error.message : "Could not save changes.");
          return false;
        }
        return true;
      } catch (err) {
        setActionError(err instanceof Error ? err.message : "Could not save changes.");
        return false;
      }
    },
    [updateQuest],
  );

  // 1. Profile loading skeleton
  if (profileLoading && user && !profile) {
    return <DashboardSkeleton />;
  }

  // 2. Profile error or missing profile
  if (profileError || !profile) {
    return (
      <div className={CONTAINER_CLASSES}>
        <section aria-labelledby="profile-error-heading" className="space-y-4">
          <h1 id="profile-error-heading" className="text-[20px] font-semibold text-foreground">
            Could not load profile
          </h1>
          <p className="text-[15px] text-muted-foreground">
            Your dashboard could not be opened right now.
          </p>
          {user ? (
            <button
              type="button"
              onClick={() => void fetchProfile(user.id)}
              className="inline-flex items-center justify-center min-h-[48px] px-5 border border-foreground bg-foreground text-background text-[15px] font-medium"
            >
              Try again
            </button>
          ) : (
            <Link
              to="/auth"
              data-prevent-swipe
              className="inline-flex items-center justify-center min-h-[48px] px-5 border border-foreground bg-foreground text-background text-[15px] font-medium"
            >
              Sign in
            </Link>
          )}
        </section>
      </div>
    );
  }

  // 3. Un-onboarded first-launch gate
  if (!profile.has_completed_first_launch) {
    return <FirstLaunchState name={profile.username || "there"} />;
  }

  // 4. Dashboard data loading skeleton
  if (loading) {
    return <DashboardSkeleton />;
  }

  // 5. Dashboard data error state
  if (error) {
    return (
      <div className={CONTAINER_CLASSES}>
        <section aria-labelledby="dashboard-error-heading" className="space-y-4">
          <h1 id="dashboard-error-heading" className="text-[20px] font-semibold text-foreground">
            Could not load tasks
          </h1>
          <p className="text-[15px] text-muted-foreground">
            Check your connection and try loading again.
          </p>
          <button
            type="button"
            onClick={() => void reload()}
            className="inline-flex items-center justify-center min-h-[48px] px-5 border border-foreground bg-foreground text-background text-[15px] font-medium"
          >
            Try again
          </button>
        </section>
      </div>
    );
  }

  const isDayZero =
    !primaryFocusQuest &&
    !completedFocusToday &&
    activeRoutines.length === 0 &&
    completedRoutinesToday.length === 0;

  const isBusy = saving || pendingQuestId !== null;
  const headerDateLabel = formatHeaderDate(effectiveTodayStr);
  const timeWindowMeta = systemPrefs?.timeWindow
    ? getTimeWindowMeta(systemPrefs.timeWindow)
    : null;

  const focusStepLabel =
    primaryFocusQuest?.linkedToGoal && pace && pace.remainingGoalQuests > 0
      ? `Goal step ${Math.min(pace.targetCycleQuests, pace.completedGoalQuests + 1)} of ${pace.targetCycleQuests}`
      : null;

  const progressPct =
    pace && pace.targetCycleQuests > 0
      ? Math.max(0, Math.min(100, Math.round((pace.completedGoalQuests / pace.targetCycleQuests) * 100)))
      : 0;

  const showTrialReminder =
    BILLING_LIVE &&
    entitlements.reverseTrial.inReminderWindow &&
    !entitlements.reverseTrial.isDismissed;

  const showZone4 = Boolean(mentorMessage) || showTrialReminder;

  const editSlots = editingQuest
    ? countReservedSlots(safeQuests, effectiveTodayStr, tz, editingQuest.id)
    : null;

  return (
    <div className={CONTAINER_CLASSES}>
      {/* Header Anchor — single compact row, no greeting or duplicated nav */}
      <header className="pb-6 border-b border-border">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
            <h1 className="text-[15px] font-semibold text-foreground">{headerDateLabel}</h1>
            {pace && (
              <span className="text-[12px] text-muted-foreground tabular-nums whitespace-nowrap">
                Day {Math.min(pace.elapsedDays, pace.cycleTotalDays)} of {pace.cycleTotalDays}
              </span>
            )}
          </div>
          {pace && (
            <span className="text-[12px] font-medium text-muted-foreground whitespace-nowrap">
              {paceDetails.badgeLabel}
            </span>
          )}
        </div>
        {isOfflineDateFallback && (
          <p className="mt-2 text-[12px] text-muted-foreground" role="status">
            Offline mode — showing tasks using your device date.
          </p>
        )}
      </header>

      {/* Main grid: identical DOM order across mobile (stacked) and xl desktop (asymmetric 2-col) */}
      <div className="mt-8 grid grid-cols-1 gap-10 xl:grid-cols-[minmax(0,1fr)_320px] xl:gap-12 xl:items-start">
        {/* Left column on xl: Action Zones (1 + 2) */}
        <div className="min-w-0 space-y-10">
          {actionError && (
            <p
              role="alert"
              className="border border-border px-4 py-3 text-[12px] text-foreground"
            >
              {actionError}
            </p>
          )}

          {/* Zone 1 — Primary Daily Focus */}
          <section aria-labelledby="focus-heading">
            <h2
              id="focus-heading"
              className="text-[12px] font-medium text-muted-foreground mb-3"
            >
              Primary focus
            </h2>

            {primaryFocusQuest ? (
              <article className="space-y-3">
                <p className="text-[20px] sm:text-[24px] font-semibold leading-snug tracking-tight text-foreground break-words">
                  {primaryFocusQuest.title}
                </p>

                {(focusStepLabel || timeWindowMeta) && (
                  <p className="text-[12px] text-muted-foreground tabular-nums">
                    {[focusStepLabel, timeWindowMeta ? `${timeWindowMeta.label} (${timeWindowMeta.hours})` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleComplete(primaryFocusQuest)}
                    className="inline-flex items-center justify-center min-h-[48px] px-5 border border-foreground bg-foreground text-background text-[15px] font-medium whitespace-nowrap disabled:opacity-50"
                  >
                    Complete
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setEditingQuest(primaryFocusQuest)}
                    className="inline-flex items-center justify-center min-h-[48px] min-w-[48px] px-4 border border-border text-foreground text-[15px] font-medium whitespace-nowrap disabled:opacity-50"
                  >
                    Edit
                  </button>
                </div>
              </article>
            ) : completedFocusToday ? (
              <article className="space-y-2">
                <p className="text-[20px] font-semibold leading-snug text-foreground">
                  {activeRoutines.length === 0
                    ? "All daily items complete"
                    : "Focus complete for today"}
                </p>
                <p className="text-[15px] text-muted-foreground break-words">
                  {completedFocusToday.title}
                </p>
              </article>
            ) : (
              <div className="space-y-4">
                <p className="text-[15px] text-muted-foreground">
                  No primary focus is set for today.
                </p>
                <div>
                  <Link
                    to="/quests"
                    data-prevent-swipe
                    className="inline-flex items-center justify-center min-h-[48px] px-5 border border-foreground bg-foreground text-background text-[15px] font-medium whitespace-nowrap"
                  >
                    Set primary focus
                  </Link>
                </div>
              </div>
            )}
          </section>

          {/* Zone 2 — Supporting Routines (omitted on Day-0 for dignified silence) */}
          {!isDayZero && (
            <section aria-labelledby="routines-heading">
              <div className="flex items-baseline justify-between gap-4 mb-3">
                <h2
                  id="routines-heading"
                  className="text-[12px] font-medium text-muted-foreground tabular-nums"
                >
                  Routines · {activeRoutines.length}/{MAX_ROUTINE_SLOTS}
                  {completedRoutinesToday.length > 0
                    ? ` · ${completedRoutinesToday.length} done`
                    : ""}
                </h2>
                <Link
                  to="/quests"
                  data-prevent-swipe
                  className="inline-flex items-center min-h-[48px] px-2 -mr-2 text-[12px] font-medium text-muted-foreground whitespace-nowrap"
                >
                  Manage
                </Link>
              </div>

              {activeRoutines.length === 0 && completedRoutinesToday.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-4">
                  <p className="text-[15px] text-muted-foreground">
                    No routines scheduled for today.
                  </p>
                  <Link
                    to="/quests"
                    data-prevent-swipe
                    className="inline-flex items-center justify-center min-h-[48px] px-4 border border-border text-[15px] font-medium text-foreground whitespace-nowrap"
                  >
                    Add routine
                  </Link>
                </div>
              ) : (
                <ul className="border-y border-border divide-y divide-border">
                  {activeRoutines.map((quest) => {
                    const metaParts: string[] = [];
                    if (quest.linkedToGoal) metaParts.push("Linked to goal");
                    if (quest.scheduledFor && quest.scheduledFor === effectiveTodayStr) {
                      metaParts.push("Scheduled today");
                    }

                    return (
                      <li key={quest.id} className="flex items-start gap-2 py-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          aria-label={`Complete ${quest.title}`}
                          onClick={() => void handleComplete(quest)}
                          className="min-h-[48px] min-w-[48px] -ml-[15px] shrink-0 flex items-center justify-center disabled:opacity-50"
                        >
                          <span
                            aria-hidden="true"
                            className="block h-[18px] w-[18px] border border-foreground/50"
                          />
                        </button>

                        <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <div className="min-w-0 py-3">
                            <p className="text-[15px] font-medium leading-snug text-foreground break-words">
                              {quest.title}
                            </p>
                            {metaParts.length > 0 && (
                              <p className="text-[12px] text-muted-foreground mt-0.5">
                                {metaParts.join(" · ")}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0 pb-1 sm:pb-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              aria-label={`Move ${quest.title} to tomorrow`}
                              onClick={() => void handleRescheduleTomorrow(quest)}
                              className="inline-flex items-center justify-center min-h-[48px] min-w-[48px] px-3 border border-border text-[12px] font-medium text-muted-foreground whitespace-nowrap disabled:opacity-50"
                            >
                              Tomorrow
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              aria-label={`Edit ${quest.title}`}
                              onClick={() => setEditingQuest(quest)}
                              className="inline-flex items-center justify-center min-h-[48px] min-w-[48px] px-3 border border-border text-[12px] font-medium text-foreground whitespace-nowrap disabled:opacity-50"
                            >
                              Edit
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}

                  {completedRoutinesToday.map((quest) => (
                    <li key={quest.id} className="flex items-start gap-2 py-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-label={`Undo completion for ${quest.title}`}
                        onClick={() => void handleUndo(quest)}
                        className="min-h-[48px] min-w-[48px] -ml-[15px] shrink-0 flex items-center justify-center disabled:opacity-50"
                      >
                        <span
                          aria-hidden="true"
                          className="flex h-[18px] w-[18px] items-center justify-center border border-muted-foreground bg-muted text-[12px] leading-none text-foreground"
                        >
                          ✓
                        </span>
                      </button>

                      <div className="min-w-0 flex-1 py-3">
                        <p className="text-[15px] leading-snug text-muted-foreground line-through break-words">
                          {quest.title}
                        </p>
                        <p className="text-[12px] text-muted-foreground mt-0.5">
                          Done today
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>

        {/* Right column on xl: Read-only Orientation Zones (3 + 4) */}
        <div className="min-w-0 space-y-10 border-t border-border pt-10 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-8">
          {/* Zone 3 — Goal Horizon, Projected Finish & ±10% Buffer */}
          <section aria-labelledby="horizon-heading">
            <h2
              id="horizon-heading"
              className="text-[12px] font-medium text-muted-foreground mb-3"
            >
              Goal horizon
            </h2>

            {!primaryGoal || !pace ? (
              <div className="space-y-4">
                <p className="text-[15px] text-muted-foreground">No goal set.</p>
                <div>
                  <Link
                    to="/profile"
                    data-prevent-swipe
                    className="inline-flex items-center justify-center min-h-[48px] px-4 border border-border text-[15px] font-medium text-foreground whitespace-nowrap"
                  >
                    Set goal
                  </Link>
                </div>
              </div>
            ) : isDayZero ? (
              <div className="space-y-3">
                <p className="text-[15px] font-medium leading-snug text-foreground break-words">
                  {primaryGoal}
                </p>
                <p className="text-[12px] text-muted-foreground tabular-nums">
                  {pace.horizonExtensionDays > 0
                    ? `Projected finish ${pace.projectedFinishDateFormatted} (+${pace.horizonExtensionDays} ${pace.horizonExtensionDays === 1 ? "day" : "days"} extended target)`
                    : `Projected finish ${pace.projectedFinishDateFormatted}`}{" "}
                  · {pace.bufferDaysTotal} flex days (±10%)
                </p>
                <div className="pt-1">
                  <Link
                    to="/journey"
                    data-prevent-swipe
                    className="inline-flex items-center justify-center min-h-[48px] px-4 border border-border text-[15px] font-medium text-foreground whitespace-nowrap"
                  >
                    View trajectory
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <p className="text-[15px] font-medium leading-snug text-foreground break-words">
                  {primaryGoal}
                </p>

                <dl className="space-y-5">
                  <div>
                    <dt className="text-[12px] text-muted-foreground">Projected finish</dt>
                    <dd className="mt-0.5">
                      <p className="text-[20px] font-semibold tabular-nums text-foreground">
                        {pace.projectedFinishDateFormatted}
                      </p>
                      <p className="text-[12px] text-muted-foreground tabular-nums mt-0.5">
                        {pace.remainingGoalQuests === 0
                          ? "All goal steps complete."
                          : pace.horizonExtensionDays > 0
                            ? `+${pace.horizonExtensionDays} ${pace.horizonExtensionDays === 1 ? "day" : "days"} extended target (${pace.targetDateFormatted})`
                            : pace.isEarlyArrival
                              ? "Ahead of target date."
                              : "On target date."}
                      </p>
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[12px] text-muted-foreground">Goal progress</dt>
                    <dd className="mt-1.5">
                      <div
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={pace.targetCycleQuests}
                        aria-valuenow={Math.min(pace.completedGoalQuests, pace.targetCycleQuests)}
                        aria-label="Goal progress"
                        className="h-2 w-full bg-muted border border-border overflow-hidden"
                      >
                        <div
                          className="h-full bg-foreground/50"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      <p className="text-[12px] text-muted-foreground tabular-nums mt-1.5">
                        {pace.completedGoalQuests} / {pace.targetCycleQuests} goal steps
                      </p>
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[12px] text-muted-foreground">Flex buffer (±10%)</dt>
                    <dd className="mt-0.5">
                      <p className="text-[15px] font-medium tabular-nums text-foreground">
                        {pace.bufferDaysRemaining} / {pace.bufferDaysTotal} flex days
                      </p>
                      {activePauseToday && (
                        <p className="text-[12px] text-muted-foreground tabular-nums mt-0.5">
                          Paused today ({activePauseToday.startDate} to {activePauseToday.endDate})
                        </p>
                      )}
                    </dd>
                  </div>
                </dl>

                {weeklyCadence.length > 0 && (
                  <div className="border-t border-border pt-4">
                    <p className="text-[12px] text-muted-foreground mb-2">Last 7 days</p>
                    <ol className="grid grid-cols-7 gap-1" aria-label="Last 7 days activity">
                      {weeklyCadence.map((day) => (
                        <li
                          key={day.dateStr}
                          aria-current={day.isToday ? "date" : undefined}
                          className="flex flex-col items-center gap-1 text-[12px] tabular-nums"
                        >
                          <span className={day.isToday ? "font-semibold text-foreground" : "text-muted-foreground"}>
                            {day.dayLabel}
                          </span>
                          <span
                            aria-hidden="true"
                            className={
                              day.completed
                                ? "block h-2.5 w-2.5 bg-foreground"
                                : "block h-2.5 w-2.5 border border-foreground/30"
                            }
                          />
                          <span className="sr-only">
                            {formatCadenceDayLabel(day.dateStr)}: {day.completed ? "done" : "open"}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                <div>
                  <Link
                    to="/journey"
                    data-prevent-swipe
                    className="inline-flex items-center justify-center min-h-[48px] px-4 border border-border text-[15px] font-medium text-foreground whitespace-nowrap"
                  >
                    View trajectory
                  </Link>
                </div>
              </div>
            )}
          </section>

          {/* Zone 4 — Conditional Low-Frequency Context / Mentor Note */}
          {showZone4 && (
            <aside
              aria-labelledby="mentor-heading"
              className="border-t border-border pt-10 space-y-4"
            >
              <h2
                id="mentor-heading"
                className="text-[12px] font-medium text-muted-foreground"
              >
                Mentor note
              </h2>

              {mentorMessage && (
                <div className="space-y-2">
                  <p className="text-[15px] leading-snug text-foreground">
                    {mentorMessage.text}
                  </p>
                  {mentorMessage.nextStep && (
                    <p className="text-[12px] leading-snug text-muted-foreground">
                      {mentorMessage.nextStep}
                    </p>
                  )}
                  <div className="pt-1">
                    <Link
                      to="/mentor"
                      data-prevent-swipe
                      className="inline-flex items-center justify-center min-h-[48px] px-4 border border-border text-[15px] font-medium text-foreground whitespace-nowrap"
                    >
                      Open Mentor
                    </Link>
                  </div>
                </div>
              )}

              {showTrialReminder && (
                <div className="border-t border-border pt-4 space-y-2">
                  <p className="text-[12px] text-muted-foreground tabular-nums">
                    {entitlements.reverseTrial.daysRemaining} days left in your Pro preview.
                  </p>
                  <Link
                    to="/subscription"
                    data-prevent-swipe
                    className="inline-flex items-center justify-center min-h-[48px] px-4 border border-border text-[12px] font-medium text-foreground whitespace-nowrap"
                  >
                    View plan
                  </Link>
                </div>
              )}
            </aside>
          )}
        </div>
      </div>

      {/* Existing EditTaskDialog mounted unchanged only when opened */}
      {editingQuest && editSlots && (
        <EditTaskDialog
          quest={editingQuest}
          open={true}
          saving={saving}
          goalLabel={primaryGoal ?? undefined}
          focusAvailable={editSlots.focusCount < 1}
          routineAvailable={editSlots.routineCount < MAX_ROUTINE_SLOTS}
          todayWeekday={todayWeekday}
          todayStr={effectiveTodayStr}
          onOpenChange={(open) => {
            if (!open) setEditingQuest(null);
          }}
          onSave={handleSaveEdit}
        />
      )}
    </div>
  );
}

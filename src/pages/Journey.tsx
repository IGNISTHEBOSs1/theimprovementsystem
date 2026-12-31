import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Calendar, ChevronDown, ChevronRight, Compass, Check, History, Loader2, MapPin, Plus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlaceholderExperience } from "@/components/shared/PlaceholderExperience";
import { TrajectoryVisualizer } from "@/components/journey/TrajectoryVisualizer";
import { useAuth } from "@/hooks/useAuth";
import { useDashboardDataContext } from "@/providers/DashboardDataProvider";
import {
  addDaysToDateKey,
  deriveGoalPace,
  deriveGoalStats,
  deriveJourneyPaceDetails,
  formatDateKey,
  isLinkedToActiveGoal,
  resolveGoalHorizonDays,
  toLocalDateKey,
  type TrajectoryPoint,
} from "@/lib/trajectory";
import { deriveGoalCompletionEvents } from "@/lib/completionsSync";
import { executeCompletionWithUndo } from "@/lib/completionUndoToast";
import { loadSystemPreferences } from "@/lib/onboardingPreferences";
import { getEffectiveEntitlements, getSubscriptionState } from "@/services/monetizationService";
import { triggerHaptic } from "@/lib/haptics";
import { getQuestRole, type Quest } from "@/types/quest";
import { cn } from "@/lib/utils";

export default function Journey() {
  const { profile } = useAuth();
  const {
    state,
    activeQuests,
    completeQuest,
    undoCompletion,
    loading,
    error,
    reload,
    todayStr,
    serverNowMs,
    completions,
  } = useDashboardDataContext();

  const [completingId, setCompletingId] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);

  const hasGoal = Boolean(profile?.primary_goal);
  const systemPrefs = loadSystemPreferences();
  const tz = profile?.timezone || "UTC";
  const entitlements = getEffectiveEntitlements(getSubscriptionState());
  const activeHorizonDays = resolveGoalHorizonDays({
    preferredHorizonDays: systemPrefs?.horizonDays,
    entitlementHorizonDays: entitlements.horizonDays,
    hasProAccess: entitlements.hasProAccess,
  });
  const goalStartDate =
    profile?.primary_goal_start_date ||
    systemPrefs?.goalStartDate ||
    (profile?.created_at ? toLocalDateKey(profile.created_at, tz) : todayStr) ||
    null;

  const safeQuests = Array.isArray(state?.quests) ? state.quests.filter(Boolean) : [];
  const completionEvents = deriveGoalCompletionEvents(safeQuests, completions, profile?.primary_goal);

  const pace = hasGoal
    ? deriveGoalPace(
        safeQuests,
        profile?.primary_goal_target_date ?? null,
        serverNowMs ?? undefined,
        profile?.primary_goal,
        {
          horizonDays: activeHorizonDays,
          timezone: tz,
          startDate: goalStartDate,
          pausePeriods: profile?.goal_pauses ?? undefined,
          completionEvents,
        },
      )
    : null;

  // Build trajectory points directly from the exact completion events feeding paceEngine
  // so every graph node matches calendar days & completedDays 1:1.
  const graphActualPoints = useMemo<TrajectoryPoint[]>(() => {
    const startKey = goalStartDate || todayStr || "";
    const questsById = new Map<string, Quest>();
    for (const q of safeQuests) questsById.set(q.id, q);

    const activeDayKeys = new Map<string, { quest: Quest; timestamp: string }>();
    const fallbackQuest: Quest = safeQuests[0] ?? {
      id: "goal-step",
      title: profile?.primary_goal ?? "Goal step",
      priority: "Essential",
      timeFrame: "Today",
      completed: true,
      failed: false,
      linkedToGoal: true,
      createdAt: startKey ? `${startKey}T12:00:00Z` : new Date().toISOString(),
    };

    for (const evt of completionEvents) {
      if (!evt || evt.cancelledAt) continue;
      if (typeof evt.units === "number" && evt.units <= 0) continue;
      let dk = evt.dayKey?.trim() || "";
      if (!dk && evt.completedAt) {
        try {
          dk = toLocalDateKey(evt.completedAt, tz);
        } catch {
          continue;
        }
      }
      if (!dk || (startKey && dk < startKey)) continue;
      const q = questsById.get(evt.questId) ?? fallbackQuest;
      const ts =
        typeof evt.completedAt === "string"
          ? evt.completedAt
          : evt.completedAt instanceof Date
            ? evt.completedAt.toISOString()
            : `${dk}T12:00:00Z`;
      if (!activeDayKeys.has(dk)) {
        activeDayKeys.set(dk, { quest: q, timestamp: ts });
      }
    }

    const sortedDays = Array.from(activeDayKeys.keys()).sort();
    return sortedDays.map((dk, idx) => ({
      position: idx + 1,
      quest: activeDayKeys.get(dk)!.quest,
      timestamp: `${dk}T12:00:00Z`,
      outcome: "completed" as const,
    }));
  }, [completionEvents, goalStartDate, todayStr, safeQuests, profile?.primary_goal, tz]);

  if (loading) {
    return (
      <div
        className="min-h-[64dvh] w-full px-5 flex items-center justify-center"
        role="status"
        aria-busy="true"
        aria-label="Loading pace"
      >
        <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">Loading pace</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-[1120px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8">
        <section
          className="rounded-[20px] border border-border bg-card p-8 text-center"
          aria-label="Pace unavailable"
        >
          <Compass className="size-8 mx-auto text-muted-foreground/60 mb-2" />
          <h2 className="text-[20px] font-bold text-foreground">
            We couldn&apos;t load your pace.
          </h2>
          <p className="mt-2 text-[15px] text-muted-foreground max-w-md mx-auto">
            Try again in a moment to see your progress graph.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-5 rounded-[12px] min-h-[44px] px-5 font-medium tracking-tight gap-2 active:scale-[0.98]"
            onClick={() => void reload()}
          >
            <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Try again</span>
          </Button>
        </section>
      </div>
    );
  }

  if (!hasGoal) {
    return (
      <div className="max-w-[1120px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8">
        <PlaceholderExperience
          icon={Compass}
          title="No goal set yet"
          message="Pick a goal in Profile to track your progress, extra days left, and finish date."
        />
      </div>
    );
  }

  const goalStats = deriveGoalStats(safeQuests, profile?.primary_goal);
  const activeGoalQuest = activeQuests.find(
    (q) => isLinkedToActiveGoal(q, profile?.primary_goal) && !q.completed && !q.failed,
  );

  const handleCompleteAnchor = async (questId: string) => {
    const questTitle = safeQuests.find((q) => q.id === questId)?.title;
    try {
      setCompletingId(questId);
      triggerHaptic("success");
      await executeCompletionWithUndo({
        questId,
        questTitle,
        dayKey: todayStr ?? undefined,
        completeQuest,
        undoCompletion,
      });
    } finally {
      setCompletingId(null);
    }
  };

  const paceDetails = deriveJourneyPaceDetails(pace);
  const targetTotal = pace?.targetCycleQuests ?? activeHorizonDays;
  const completedDays = pace?.completedGoalQuests ?? 0;
  const elapsed = pace?.elapsedDays ?? 1;
  const bufferTotal = pace?.bufferDaysTotal ?? Math.max(1, Math.round(targetTotal * 0.1));
  const bufferLeft = pace?.bufferDaysRemaining ?? bufferTotal;
  const bufferUsed = Math.max(0, bufferTotal - bufferLeft);
  const daysLeft = pace?.daysRemaining ?? targetTotal;
  const extensionDays = pace?.horizonExtensionDays ?? 0;
  const finishLabel = pace?.projectedFinishDateFormatted ?? pace?.targetDateFormatted ?? "—";
  const originalTargetLabel =
    extensionDays > 0 && pace?.targetDate
      ? formatDateKey(
          profile?.primary_goal_target_date ||
            (goalStartDate ? addDaysToDateKey(goalStartDate, targetTotal) : pace.targetDate),
        )
      : undefined;
  const avgDaysPerWeek =
    pace && pace.actualDailyPace > 0
      ? Math.min(7, Math.round(pace.actualDailyPace * 7 * 10) / 10)
      : 0;

  // Group goal-linked steps by plain roles (Focus vs. Routines)
  const linkedGoalQuests = safeQuests.filter((q) =>
    isLinkedToActiveGoal(q, profile?.primary_goal),
  );
  const focusSteps = linkedGoalQuests.filter((q) => getQuestRole(q) === "focus");
  const routineSteps = linkedGoalQuests.filter((q) => getQuestRole(q) === "routine");
  const focusDone = focusSteps.filter((q) => q.completed).length;
  const routineDone = routineSteps.filter((q) => q.completed).length;
  const completionPct = goalStats.linked > 0 ? Math.round((goalStats.completed / goalStats.linked) * 100) : 100;
  const totalRoleDone = Math.max(1, focusDone + routineDone);
  const focusSharePct = Math.round((focusDone / totalRoleDone) * 100);

  // Number of slots displayed for the diminishing extra-days bar
  const cushionSlots = Math.min(bufferTotal, 15);
  const intactSlots = Math.round((bufferLeft / Math.max(1, bufferTotal)) * cushionSlots);
  const bufferDepleted = bufferLeft === 0 && extensionDays > 0;

  return (
    <div className="max-w-[1120px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8 space-y-6">
      {/* ── 1. Goal Title + History ── */}
      <header className="flex items-start justify-between gap-4">
        <h1 className="min-w-0 text-page-title font-bold text-foreground line-clamp-2 break-words">
          {pace?.paceStatus === "complete" ? "Goal done" : profile?.primary_goal}
        </h1>
        <Link
          to="/profile/history"
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-[12px] border border-border bg-card text-btn-sm font-medium text-foreground hover:bg-muted transition-colors active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <History className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
          <span>History</span>
          <ChevronRight className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
        </Link>
      </header>

      {/* ── 2. THE HERO: Broad Progress Graph + Built-in Telemetry Grid ── */}
      <section aria-label="Progress graph" className="space-y-3">
        <TrajectoryVisualizer
          completedQuests={completedDays}
          targetQuests={targetTotal}
          elapsedDays={elapsed}
          daysRemaining={daysLeft}
          isHorizonExpired={pace?.isHorizonExpired ?? false}
          actualPoints={graphActualPoints}
          bufferDaysRemaining={bufferLeft}
          bufferDaysTotal={bufferTotal}
          paceRatio={pace?.paceRatio ?? 1.0}
          isOnTrack={pace ? pace.isOnTrack : bufferLeft > 0}
          paceStatus={paceDetails.status}
          usingBuffer={pace?.usingBuffer ?? false}
          goalLabel={profile?.primary_goal || undefined}
          finishDateLabel={finishLabel !== "—" ? finishLabel : undefined}
          originalTargetDateLabel={originalTargetLabel}
          goalStartDate={goalStartDate}
          timezone={tz}
          weeklyRhythmLabel={`${avgDaysPerWeek}d/wk`}
          cycleTotalDays={pace?.cycleTotalDays ?? targetTotal}
          horizonExtensionDays={extensionDays}
          isEarlyArrival={pace?.isEarlyArrival ?? false}
          allowScrubbing={entitlements.canUseForecastScrubbing}
        />

        {pace?.isVirtualHorizon && (
          <div
            className="flex flex-wrap items-center justify-between gap-2.5 pl-1 py-0.5 text-[13px] text-muted-foreground"
            role="status"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <MapPin className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span>No end date set — {targetTotal}-day plan.</span>
            </span>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="min-h-[44px] px-3.5 rounded-[12px] text-[13px] font-medium gap-1.5 text-foreground whitespace-nowrap shrink-0"
            >
              <Link to="/profile">
                <Calendar className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                <span>Pick a date</span>
                <ArrowRight className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        )}
      </section>

      {/* ── 3. Diminishing Extra Days Buffer (drains down 1 per missed day) ── */}
      <section
        aria-label="Extra days left"
        className="border-t border-border pt-6 space-y-3"
      >
        <div className="flex items-baseline justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[15px] font-semibold text-foreground">
              Extra days left
            </h2>
            <p className="text-[13px] font-mono text-muted-foreground tabular-nums">
              {extensionDays > 0
                ? `${bufferTotal} missed · +${extensionDays}d added`
                : bufferUsed > 0
                  ? `${bufferUsed} missed · date held`
                  : `${bufferTotal} ready`}
            </p>
          </div>
          <span
            className={cn(
              "font-mono text-[16px] font-semibold tabular-nums shrink-0",
              bufferDepleted ? "text-destructive" : "text-foreground",
            )}
          >
            {bufferLeft} / {bufferTotal}
          </span>
        </div>

        <div
          className="grid gap-1.5 pt-0.5"
          style={{ gridTemplateColumns: `repeat(${cushionSlots}, minmax(0, 1fr))` }}
          role="meter"
          aria-label={`${bufferLeft} of ${bufferTotal} extra days left`}
          aria-valuemin={0}
          aria-valuemax={bufferTotal}
          aria-valuenow={bufferLeft}
        >
          {Array.from({ length: cushionSlots }).map((_, i) => {
            const isIntact = i < intactSlots;
            return (
              <div
                key={i}
                className={cn(
                  "h-3 rounded-[4px] transition-all duration-300",
                  isIntact
                    ? "bg-primary"
                    : "border border-dashed border-muted-foreground/35 bg-transparent",
                )}
              />
            );
          })}
        </div>
      </section>

      {/* ── 4. Today's Step (Direct Action) ── */}
      <section
        aria-label="Today's step"
        className="rounded-[20px] border border-border bg-card p-5 space-y-3"
      >
        <h2 className="text-[14px] font-semibold text-foreground">
          Today&apos;s step
        </h2>

        {activeGoalQuest ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-[16px] font-semibold text-foreground break-words">
                {activeGoalQuest.title}
              </p>
            </div>

            <Button
              size="sm"
              loading={completingId === activeGoalQuest.id}
              disabled={completingId === activeGoalQuest.id}
              onClick={() => void handleCompleteAnchor(activeGoalQuest.id)}
              className="rounded-[12px] min-h-[44px] px-5 font-semibold text-[14px] gap-1.5 shrink-0 bg-primary hover:bg-primary-hover text-primary-foreground transition-colors duration-150"
            >
              {completingId !== activeGoalQuest.id && <Check className="size-4 shrink-0" aria-hidden="true" />}
              <span>{completingId === activeGoalQuest.id ? "Saving…" : "Mark done"}</span>
            </Button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium text-foreground">
                No goal task picked for today.
              </p>
            </div>
            <Button
              asChild
              size="sm"
              className="rounded-[12px] min-h-[44px] px-5 font-semibold text-[14px] gap-1.5 shrink-0 active:scale-[0.98] bg-primary hover:bg-primary-hover text-primary-foreground transition-colors duration-150 whitespace-nowrap"
            >
              <Link to="/quests">
                <Plus className="size-4 shrink-0" aria-hidden="true" />
                <span>Pick a task</span>
                <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        )}
      </section>

      {/* ── 5. Full Breakdown (Corbel Segmented Split Bar + Counts) ── */}
      <section aria-label="Full details" className="pt-1">
        <Button
          type="button"
          variant="outline"
          aria-expanded={showDetails}
          onClick={() => setShowDetails((prev) => !prev)}
          className="w-full min-h-[44px] px-4 rounded-[12px] justify-between text-[14px] font-medium text-foreground"
        >
          <span>Step breakdown</span>
          <ChevronDown
            className={cn(
              "size-4 text-muted-foreground transition-transform duration-150",
              showDetails && "rotate-180",
            )}
            aria-hidden="true"
          />
        </Button>

        {showDetails && (
          <div className="mt-3 rounded-[20px] border border-border bg-card p-5 space-y-5">
            {/* Corbel-style segmented split bar across Focus vs Routines */}
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[14px] font-medium text-foreground">
                  Completed split
                </span>
                <span className="font-mono text-[13px] font-semibold text-foreground tabular-nums">
                  {goalStats.completed} done · {completionPct}%
                </span>
              </div>

              {focusSteps.length > 0 || routineSteps.length > 0 ? (
                <>
                  <div className="h-2.5 w-full flex gap-1 rounded-full overflow-hidden bg-muted">
                    {focusDone > 0 && (
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-300"
                        style={{ width: `${focusSharePct}%` }}
                      />
                    )}
                    {routineDone > 0 && (
                      <div
                        className="h-full rounded-full bg-foreground/75 transition-all duration-300"
                        style={{ width: `${100 - focusSharePct}%` }}
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="inline-flex items-center gap-2 text-foreground">
                        <span className="size-2.5 rounded-full bg-primary shrink-0" aria-hidden="true" />
                        <span>Focus</span>
                      </span>
                      <span className="font-mono text-muted-foreground tabular-nums">
                        {focusDone}/{focusSteps.length}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="inline-flex items-center gap-2 text-foreground">
                        <span className="size-2.5 rounded-full bg-foreground/75 shrink-0" aria-hidden="true" />
                        <span>Routines</span>
                      </span>
                      <span className="font-mono text-muted-foreground tabular-nums">
                        {routineDone}/{routineSteps.length}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-[13px] text-muted-foreground font-mono">
                  0 / {targetTotal}
                </p>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

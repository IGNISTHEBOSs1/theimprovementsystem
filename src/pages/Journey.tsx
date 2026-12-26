import { useState } from "react";
import { Link } from "react-router-dom";
import { Compass, Check, Plus, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlaceholderExperience } from "@/components/shared/PlaceholderExperience";
import { TrajectoryVisualizer } from "@/components/journey/TrajectoryVisualizer";
import { useAuth } from "@/hooks/useAuth";
import { useDashboardDataContext } from "@/providers/DashboardDataProvider";
import {
  deriveGoalPace,
  deriveGoalStats,
  deriveTrajectory,
  derivePriorityBreakdown,
  isLinkedToActiveGoal,
  deriveJourneyPaceDetails,
  resolveGoalHorizonDays,
  toLocalDateKey,
} from "@/lib/trajectory";
import { deriveGoalCompletionEvents } from "@/lib/completionsSync";
import { executeCompletionWithUndo } from "@/lib/completionUndoToast";
import { loadSystemPreferences } from "@/lib/onboardingPreferences";
import { getEffectiveEntitlements, getSubscriptionState } from "@/services/monetizationService";
import { triggerHaptic } from "@/lib/haptics";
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

  if (loading) {
    return (
      <div className="max-w-[1120px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8 space-y-6 animate-pulse">
        <div className="h-8 w-48 rounded-[12px] bg-muted" />
        <div className="h-80 rounded-[20px] bg-muted" aria-label="Loading trajectory" />
        <div className="h-44 rounded-[20px] bg-muted" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-[1120px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8">
        <section
          className="rounded-[20px] border border-border bg-card p-8 text-center milled-slab"
          aria-label="Trajectory unavailable"
        >
          <Compass className="size-8 mx-auto text-muted-foreground/60 mb-2" />
          <h2 className="text-[20px] font-bold font-sans text-foreground">
            We couldn’t load your trajectory.
          </h2>
          <p className="mt-2 text-[15px] font-sans text-muted-foreground max-w-md mx-auto">
            Unable to compute trajectory from stored commitment history.
          </p>
          <Button variant="outline" size="sm" className="mt-5 rounded-[12px] min-h-[44px] px-5 font-medium tracking-tight active:scale-[0.98]" onClick={() => void reload()}>
            Try again
          </Button>
        </section>
      </div>
    );
  }

  const hasGoal = Boolean(profile?.primary_goal);
  if (!hasGoal) {
    return (
      <div className="max-w-[1120px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8">
        <PlaceholderExperience
          icon={Compass}
          title="No primary goal set"
          message="Set your primary focus and target timeline in Profile to track your daily pace and safety buffer."
        />
      </div>
    );
  }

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
  const completionEvents = deriveGoalCompletionEvents(state.quests, completions, profile?.primary_goal);

  const goalStats = deriveGoalStats(state.quests, profile?.primary_goal);
  const trajectory = deriveTrajectory(state.quests, profile?.primary_goal, tz);
  const pace = deriveGoalPace(
    state.quests,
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
  );

  const priorityBreakdown = derivePriorityBreakdown(state.quests, profile?.primary_goal);
  const accuracyPct = goalStats.linked > 0 ? Math.round((goalStats.completed / goalStats.linked) * 100) : 100;

  const activeGoalQuest = activeQuests.find(
    (q) => isLinkedToActiveGoal(q, profile?.primary_goal) && !q.completed && !q.failed,
  );

  const handleCompleteAnchor = async (questId: string) => {
    const questTitle = state.quests.find((q) => q.id === questId)?.title;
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

  // Authoritative pace details derived from trajectory.ts engine
  const paceDetails = deriveJourneyPaceDetails(pace);
  const targetTotal = pace?.targetCycleQuests ?? activeHorizonDays;
  const completedDays = pace?.completedGoalQuests ?? 0;
  const bufferTotal = pace?.bufferDaysTotal ?? Math.max(1, Math.round(targetTotal * 0.1));
  const buffer = pace?.bufferDaysRemaining ?? bufferTotal;
  const daysLeft = pace?.daysRemaining ?? targetTotal;
  const finishLabel = pace?.projectedFinishDateFormatted ?? pace?.targetDateFormatted ?? "—";

  return (
    <div className="max-w-[1120px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8 space-y-6 sm:space-y-8">
      {/* ── 1. Real Value Header (Goal + Live Numbers First, Zero Jargon Badges) ── */}
      <header className="space-y-5">
        <div className="flex items-start justify-between gap-4">
          <h1 className="min-w-0 text-2xl sm:text-3xl font-bold tracking-tight text-foreground leading-[1.15] line-clamp-2">
            {pace?.paceStatus === "complete" ? "Goal done" : profile?.primary_goal}
          </h1>
          <Link
            to="/profile/history"
            className="inline-flex items-center min-h-[44px] px-4 rounded-full border border-border bg-card text-[13px] font-medium text-foreground hover:bg-muted transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            History
          </Link>
        </div>

        {/* High-value scannable numbers right at the top */}
        <div className="grid grid-cols-3 divide-x divide-border border-y border-border py-4">
          <div className="pr-3 sm:pr-5 min-w-0">
            <span className="text-[12px] text-muted-foreground block">Done</span>
            <span className="text-2xl sm:text-3xl font-mono font-semibold text-foreground tabular-nums leading-tight block mt-0.5">
              {completedDays}
            </span>
            <span className="text-[12px] font-mono text-muted-foreground tabular-nums block truncate">
              of {targetTotal}
            </span>
          </div>

          <div className="px-3 sm:px-5 min-w-0">
            <span className="text-[12px] text-muted-foreground block">Days left</span>
            <span className="text-2xl sm:text-3xl font-mono font-semibold text-foreground tabular-nums leading-tight block mt-0.5">
              {daysLeft}
            </span>
            <span className="text-[12px] font-mono text-muted-foreground tabular-nums block truncate">
              {finishLabel}
            </span>
          </div>

          <div className="pl-3 sm:pl-5 min-w-0">
            <span className="text-[12px] text-muted-foreground block">Extra days</span>
            <span className="text-2xl sm:text-3xl font-mono font-semibold text-foreground tabular-nums leading-tight block mt-0.5">
              {buffer}
            </span>
            <span className="text-[12px] font-mono text-muted-foreground tabular-nums block truncate">
              of {bufferTotal} left
            </span>
          </div>
        </div>

        <p className="text-[14px] text-muted-foreground leading-relaxed">
          {paceDetails.explanation}
        </p>
      </header>

      {/* ── 2. Smooth, Easy-to-Read Progress Chart ── */}
      <section aria-label="Progress chart" className="space-y-3">
        <TrajectoryVisualizer
          completedQuests={completedDays}
          targetQuests={targetTotal}
          elapsedDays={pace?.elapsedDays ?? 1}
          daysRemaining={pace?.daysRemaining ?? Math.max(0, targetTotal - 1)}
          isHorizonExpired={pace?.isHorizonExpired ?? false}
          actualPoints={trajectory.actual}
          bufferDaysRemaining={pace?.bufferDaysRemaining ?? bufferTotal}
          paceRatio={pace?.paceRatio ?? 1.0}
          isOnTrack={pace ? pace.isOnTrack : buffer > 0}
          paceStatus={paceDetails.status}
          usingBuffer={pace?.usingBuffer ?? false}
          goalLabel={profile?.primary_goal || undefined}
          cycleTotalDays={pace?.cycleTotalDays ?? targetTotal}
          horizonExtensionDays={pace?.horizonExtensionDays ?? 0}
          isEarlyArrival={pace?.isEarlyArrival ?? false}
        />

        {pace?.isVirtualHorizon && (
          <div
            className="flex items-start gap-2 pl-1 py-0.5 text-[13px] text-muted-foreground"
            role="status"
          >
            <MapPin className="size-3.5 shrink-0 mt-0.5 text-muted-foreground" aria-hidden="true" />
            <span>
              No end date set yet — showing a{" "}
              <span className="font-medium text-foreground">{targetTotal}-day plan</span>.{" "}
              <Link to="/profile" className="underline underline-offset-2 hover:text-foreground transition-colors">
                Pick a date in Profile
              </Link>
              .
            </span>
          </div>
        )}
      </section>

      {/* ── 3. Today's Step ── */}
      <section
        aria-label="Today's step"
        className="py-5 border-y border-border"
      >
        <h2 className="text-[14px] font-semibold text-foreground mb-2">
          Today&apos;s step
        </h2>

        {activeGoalQuest ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-[16px] font-semibold text-foreground">
                {activeGoalQuest.title}
              </p>
              <p className="text-[13px] text-muted-foreground mt-0.5">
                Completing this moves you one day closer.
              </p>
            </div>

            <Button
              size="sm"
              disabled={completingId === activeGoalQuest.id}
              onClick={() => void handleCompleteAnchor(activeGoalQuest.id)}
              className="rounded-full min-h-[44px] px-5 font-semibold text-[14px] shrink-0 active:scale-[0.98] bg-primary hover:bg-primary-hover text-primary-foreground transition-colors duration-150"
            >
              <Check className="size-4 mr-1.5" aria-hidden="true" />
              {completingId === activeGoalQuest.id ? "Saving…" : "Mark done"}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium text-foreground">
                No goal task picked for today.
              </p>
              <p className="text-[13px] text-muted-foreground mt-0.5">
                Choose one focus task to keep moving forward.
              </p>
            </div>
            <Button
              asChild
              size="sm"
              className="rounded-full min-h-[44px] px-5 font-semibold text-[14px] shrink-0 active:scale-[0.98] bg-primary hover:bg-primary-hover text-primary-foreground transition-colors duration-150 whitespace-nowrap"
            >
              <Link to="/quests">
                <Plus className="size-4 mr-1.5" aria-hidden="true" />
                Pick a task
              </Link>
            </Button>
          </div>
        )}
      </section>

      {/* ── 4. Simple Breakdown ── */}
      <section className="space-y-6" aria-label="Details">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-0 sm:divide-x divide-border">
          <div className="sm:pr-6 space-y-2.5 text-[13px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-foreground">
                Extra days left
              </span>
              <span className="font-mono font-semibold text-muted-foreground tabular-nums">
                {buffer} of {bufferTotal}
              </span>
            </div>
            <div
              className="grid gap-1.5 py-1"
              style={{ gridTemplateColumns: `repeat(${Math.min(bufferTotal, 15)}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: Math.min(bufferTotal, 15) }).map((_, i) => {
                const isIntact = i < Math.round((buffer / Math.max(1, bufferTotal)) * Math.min(bufferTotal, 15));
                return (
                  <div
                    key={i}
                    className={cn(
                      "h-2.5 rounded-full transition-colors",
                      isIntact ? "bg-primary" : "bg-muted",
                    )}
                    title={`Extra day ${i + 1}: ${isIntact ? "Left" : "Used"}`}
                  />
                );
              })}
            </div>
            <p className="text-[13px] text-muted-foreground">
              Built-in wiggle room so a missed day won&apos;t push back your goal.
            </p>
          </div>

          <div className="sm:pl-6 space-y-1.5 text-[13px] pt-5 sm:pt-0 border-t sm:border-t-0 border-border">
            <span className="font-medium text-foreground block">
              Daily pace
            </span>
            <div className="flex items-baseline gap-1.5 pt-0.5">
              <span className="text-2xl sm:text-3xl font-mono font-semibold text-foreground tabular-nums">
                {pace?.actualDailyPace ?? 0}
              </span>
              <span className="text-muted-foreground">steps per day</span>
            </div>
            <p className="text-[13px] text-muted-foreground tabular-nums">
              Plan: 1.0/day · Needed now: {pace?.requiredDailyPace ?? 1.0}/day
            </p>
          </div>
        </div>

        {/* Simple priority breakdown */}
        <div className="pt-5 border-t border-border text-[13px] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[14px] font-semibold text-foreground">
              By priority
            </span>
            <span className="font-mono text-muted-foreground text-[12px] tabular-nums">
              {goalStats.completed} done · {goalStats.failed} missed · {accuracyPct}%
            </span>
          </div>

          {priorityBreakdown.length > 0 ? (
            <div className="space-y-3">
              {priorityBreakdown.map(({ priority, completed, total }) => {
                const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
                return (
                  <div key={priority} className="space-y-1.5">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-medium text-foreground">{priority}</span>
                      <span className="font-mono text-muted-foreground tabular-nums">
                        {completed} of {total} ({rate}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-500 ease-smooth"
                        style={{ transform: `scaleX(${Math.min(100, Math.max(0, rate)) / 100})` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-[13px] text-muted-foreground">
              Finish a goal task to start tracking progress here.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

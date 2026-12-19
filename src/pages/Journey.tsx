import { useState } from "react";
import { Link } from "react-router-dom";
import { Compass, Check, Plus, ShieldCheck, AlertCircle, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
      <div className="w-full px-5 sm:px-6 lg:px-8 pt-2 pb-2 sm:py-6 space-y-6 animate-pulse">
        <div className="h-8 w-48 rounded-[12px] bg-muted" />
        <div className="h-80 rounded-[20px] bg-muted" aria-label="Loading trajectory" />
        <div className="h-44 rounded-[20px] bg-muted" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full px-5 sm:px-6 lg:px-8 pt-2 pb-2 sm:py-6">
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
      <div className="w-full px-5 sm:px-6 lg:px-8 pt-2 pb-2 sm:py-6">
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

  return (
    <div className="w-full px-5 sm:px-6 lg:px-8 pt-2 pb-4 sm:py-6 space-y-6">
      {/* ── 1. HEADER & INLINE PACE STATUS (UNBOXED CANVAS SUMMARY) ── */}
      <header className="space-y-2.5 pb-4 border-b border-border/50">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge
              variant={
                paceDetails.badgeVariant === "success"
                  ? "success"
                  : paceDetails.badgeVariant === "warning"
                  ? "warning"
                  : paceDetails.badgeVariant === "destructive"
                  ? "destructive"
                  : "neutral"
              }
              className="gap-1.5 py-1 px-2.5 text-xs font-mono font-medium rounded-full"
            >
              {paceDetails.badgeVariant === "success" ? (
                <ShieldCheck className="size-3.5 text-kinetic-ink shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle
                  className={cn(
                    "size-3.5 shrink-0",
                    paceDetails.badgeVariant === "warning"
                      ? "text-muted-foreground"
                      : paceDetails.badgeVariant === "destructive"
                      ? "text-foreground"
                      : "text-muted-foreground",
                  )}
                  aria-hidden="true"
                />
              )}
              <span>{paceDetails.label}</span>
            </Badge>
            <span className="text-xs font-mono text-muted-foreground tabular-nums">
              Day {pace?.elapsedDays ?? 1} of {pace?.cycleTotalDays ?? targetTotal}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-mono text-muted-foreground tabular-nums">
              {pace?.targetDateFormatted ?? `${targetTotal}-Day Cycle`} ·{" "}
              {daysLeft === 0 ? "Target date reached" : `${daysLeft}d left`}
            </span>
            <Link
              to="/profile/history"
              className="text-[13px] font-medium text-kinetic-ink hover:underline whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
            >
              History →
            </Link>
          </div>
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          {profile?.primary_goal}
        </h1>

        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1.5" aria-label="Pace status">
          <p className="text-sm text-muted-foreground leading-snug">
            {paceDetails.explanation}
          </p>
          <span className="text-xs font-mono text-muted-foreground tabular-nums shrink-0">
            {completedDays}/{targetTotal} done · {buffer}/{bufferTotal} flex days intact
          </span>
        </div>
      </header>

      {/* ── 2. PRIMARY FOCUS: VISUAL TRAJECTORY CHART (CHART-FIRST HIERARCHY) ── */}
      <section aria-label="Visual Trajectory Chart" className="space-y-3">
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
            className="flex items-start gap-2 border-l-2 border-border/70 pl-3 py-0.5 text-[13px] font-sans text-muted-foreground"
            role="status"
          >
            <MapPin className="size-3.5 shrink-0 mt-0.5 text-muted-foreground" aria-hidden="true" />
            <span>
              No target date set — showing a{" "}
              <span className="font-medium text-foreground">{targetTotal}-day estimate</span> from today.{" "}
              <Link to="/profile" className="underline underline-offset-2 hover:text-foreground transition-colors">
                Set a date in Profile
              </Link>{" "}
              for accurate tracking.
            </span>
          </div>
        )}
      </section>

      {/* ── 3. IMMEDIATE ACTION STRIP (BORDERLESS HORIZONTAL ACTION BAND) ── */}
      <section
        aria-label="Next action for today"
        className="py-4 border-y border-border/50"
      >
        <span className="text-[12px] font-mono uppercase tracking-[0.06em] text-muted-foreground block mb-2">
          Today&apos;s Next Step
        </span>

        {activeGoalQuest ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
            <div className="min-w-0 flex-1 flex items-start gap-2.5">
              <span className="size-2 rounded-full bg-kinetic mt-2 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-base font-semibold text-foreground truncate">
                  {activeGoalQuest.title}
                </p>
                <p className="text-[13px] text-muted-foreground mt-0.5">
                  Completing this keeps your pace inside your safety buffer.
                </p>
              </div>
            </div>

            <Button
              size="sm"
              disabled={completingId === activeGoalQuest.id}
              onClick={() => void handleCompleteAnchor(activeGoalQuest.id)}
              className="rounded-[12px] min-h-[44px] px-5 font-medium tracking-tight text-[13px] shrink-0 active:scale-[0.98] bg-primary hover:bg-primary-hover text-primary-foreground transition-colors duration-150"
            >
              <Check className="size-4 mr-1.5" />
              {completingId === activeGoalQuest.id ? "Recording..." : "Complete Today's Focus"}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-sm sm:text-base font-semibold text-foreground">
                No commitment linked to your goal today.
              </p>
              <p className="text-[13px] text-muted-foreground mt-0.5">
                Choose today&apos;s primary focus to advance toward your milestone.
              </p>
            </div>
            <Button
              asChild
              size="sm"
              className="rounded-[12px] min-h-[44px] px-5 font-medium tracking-tight text-[13px] shrink-0 active:scale-[0.98] bg-primary hover:bg-primary-hover text-primary-foreground transition-colors duration-150 whitespace-nowrap"
            >
              <Link to="/quests">
                <Plus className="size-4 mr-1.5" />
                Commit to Today&apos;s Focus
              </Link>
            </Button>
          </div>
        )}
      </section>

      {/* ── 4. PACE & EVIDENCE TELEMETRY (UNBOXED HAIRLINE METRICS) ── */}
      <section className="space-y-6" aria-label="Pace and Priority Breakdown">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-0 sm:divide-x divide-border/50">
          {/* Flex Buffer capsules */}
          <div className="sm:pr-6 space-y-2.5 text-[13px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-muted-foreground">
                Flex Buffer Reserve
              </span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {buffer} / {bufferTotal} intact
              </span>
            </div>
            <div
              className="grid gap-1.5 py-1"
              style={{ gridTemplateColumns: `repeat(${bufferTotal}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: bufferTotal }).map((_, i) => {
                const isIntact = i < buffer;
                return (
                  <div
                    key={i}
                    className={cn(
                      "h-2 rounded-full transition-colors",
                      isIntact
                        ? "bg-primary"
                        : "bg-muted-foreground/20",
                    )}
                    title={`Flex Day ${i + 1}: ${isIntact ? "Intact" : "Used"}`}
                  />
                );
              })}
            </div>
            <p className="text-[13px] text-muted-foreground">
              ±10% buffer keeps missed days from derailing your goal.
            </p>
          </div>

          {/* Daily Completion Velocity */}
          <div className="sm:pl-6 space-y-1.5 text-[13px] pt-4 sm:pt-0 border-t sm:border-t-0 border-border/50">
            <span className="font-medium text-muted-foreground block">
              Daily Completion Velocity
            </span>
            <div className="flex items-baseline gap-1.5 pt-0.5">
              <span className="text-2xl sm:text-3xl font-mono font-semibold text-foreground tabular-nums">
                {pace?.actualDailyPace ?? 0}
              </span>
              <span className="text-muted-foreground">completions / day</span>
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              Target 1.0/day · Required catch-up {pace?.requiredDailyPace ?? 1.0}/day
            </p>
          </div>
        </div>

        {/* Evidence Breakdown directly on canvas */}
        <div className="pt-5 border-t border-border/50 text-[13px] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-foreground">
              Progress by Evidence
            </span>
            <span className="font-mono text-muted-foreground text-[12px] tabular-nums">
              {goalStats.completed} completed / {goalStats.failed} missed ({accuracyPct}% follow-through)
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
                        {completed} / {total} — {rate}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-muted/60 overflow-hidden">
                      <div
                        className="h-full w-full origin-left rounded-full bg-kinetic transition-transform duration-500 ease-smooth"
                        style={{ transform: `scaleX(${Math.min(100, Math.max(0, rate)) / 100})` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-[13px] text-muted-foreground">
              Complete goal-linked commitments to populate priority evidence distribution.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

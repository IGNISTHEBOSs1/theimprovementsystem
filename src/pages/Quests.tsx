import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { AlertCircle, CalendarClock, CheckSquare, Pause, Play, Plus, Repeat, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { PrimaryActionPanel } from "@/components/dashboard/PrimaryActionPanel";
import { TodaysCommitment } from "@/components/quests/TodaysCommitment";
import { QuestCard } from "@/components/quests/QuestCard";
import { CapacityMeter } from "@/components/quests/CapacityMeter";
import { EditTaskDialog, type EditTaskUpdates } from "@/components/quests/EditTaskDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/hooks/useAuth";
import { useDashboardDataContext } from "@/providers/DashboardDataProvider";
import { nextEligibleDayLabel, MAX_ROUTINE_SLOTS, type CadencePreset } from "@/hooks/useDashboardData";
import { getServerLocalDate, toServerLocalDate, type ServerLocalDate } from "@/lib/serverTime";
import { soundEngine } from "@/hooks/useSoundEffects";
import { toast } from "@/hooks/use-toast";
import { executeCompletionWithUndo } from "@/lib/completionUndoToast";
import { cn } from "@/lib/utils";
import { type Quest, type QuestPriority, type QuestRole, getQuestRole } from "@/types/quest";
import { deriveGoalPace, deriveGoalStats, resolveGoalHorizonDays, toLocalDateKey } from "@/lib/trajectory";
import { deriveGoalCompletionEvents } from "@/lib/completionsSync";
import { loadSystemPreferences } from "@/lib/onboardingPreferences";
import { getEffectiveEntitlements, getSubscriptionState } from "@/services/monetizationService";

interface RecommitPrefill {
  title: string;
  priority: QuestPriority;
  linkedToGoal: boolean;
  role?: QuestRole;
}

export default function Quests() {
  const { profile } = useAuth();
  const {
    state,
    loading,
    error,
    saving,
    todayStr,
    serverNowMs,
    completions,
    activeQuests,
    completedFocusToday,
    completeQuest,
    undoCompletion,
    cancelQuest,
    updateQuest,
    commitToTodaysQuest,
    pauseSeries,
    resumeSeries,
    rescheduleQuest,
    reload,
  } = useDashboardDataContext();

  const [commitError, setCommitError] = useState(false);
  const [completeError, setCompleteError] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState(false);
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [editingQuest, setEditingQuest] = useState<Quest | null>(null);

  const location = useLocation();
  const navigate = useNavigate();
  const locationState = location.state as { prefill?: RecommitPrefill; openNewCommitment?: boolean } | null;
  const [recommitPrefill, setRecommitPrefill] = useState<RecommitPrefill | undefined>(
    () => locationState?.prefill,
  );
  const [formTargetRole, setFormTargetRole] = useState<QuestRole | undefined>(recommitPrefill?.role);
  const [showCommitForm, setShowCommitForm] = useState(Boolean(recommitPrefill || locationState?.openNewCommitment));

  const focusQuest = activeQuests.find((q) => getQuestRole(q) === "focus");
  const routineQuests = activeQuests.filter((q) => getQuestRole(q) === "routine");
  const focusAvailable = !focusQuest && !completedFocusToday;
  const routineAvailable = routineQuests.length < MAX_ROUTINE_SLOTS;
  const canAddAny = focusAvailable || routineAvailable;

  // Dynamically respond to incoming navigation state
  useEffect(() => {
    const s = location.state as { prefill?: RecommitPrefill; openNewCommitment?: boolean } | null;
    if (s?.openNewCommitment || s?.prefill) {
      if (s.prefill) {
        setRecommitPrefill(s.prefill);
        setFormTargetRole(s.prefill.role);
      } else {
        setFormTargetRole(focusAvailable ? "focus" : "routine");
      }
      setShowCommitForm(true);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, navigate, location.pathname, focusAvailable]);

  // Fast-path listener when user triggers commitment shortcut while already on /quests
  useEffect(() => {
    const handleOpenCommitment = () => {
      setFormTargetRole(focusAvailable ? "focus" : "routine");
      setShowCommitForm(true);
    };
    window.addEventListener("kinetic:open-commitment", handleOpenCommitment);
    return () => window.removeEventListener("kinetic:open-commitment", handleOpenCommitment);
  }, [focusAvailable]);

  const [serverLocal, setServerLocal] = useState<ServerLocalDate | null>(null);
  const goalStats = deriveGoalStats(state.quests, profile?.primary_goal);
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
  const resolvedHorizonDays = pace?.targetCycleQuests ?? activeHorizonDays;

  useEffect(() => {
    let cancelled = false;
    getServerLocalDate(profile?.timezone)
      .then((result) => {
        if (!cancelled) setServerLocal(result);
      })
      .catch(() => {
        // Degrades gracefully
      });
    return () => {
      cancelled = true;
    };
  }, [profile?.timezone]);

  const seriesMap = new Map<string, Quest[]>();
  for (const quest of state.quests) {
    if (!quest.seriesId) continue;
    const existing = seriesMap.get(quest.seriesId) ?? [];
    existing.push(quest);
    seriesMap.set(quest.seriesId, existing);
  }

  const activeDay = serverLocal?.dateStr || todayStr;
  const rescheduledQuests = activeDay
    ? state.quests
        .filter(
          (q) =>
            getQuestRole(q) === "routine" &&
            !q.completed &&
            !q.failed &&
            Boolean(q.scheduledFor && q.scheduledFor > activeDay),
        )
        .sort((a, b) => (a.scheduledFor || "").localeCompare(b.scheduledFor || ""))
    : [];

  const pausedSeries = Array.from(seriesMap.values())
    .map((occurrences) => occurrences.reduce((a, b) => (a.createdAt > b.createdAt ? a : b)))
    .filter(
      (mostRecent) =>
        mostRecent.seriesId &&
        (!mostRecent.recurrenceDays || mostRecent.recurrenceDays.length === 0) &&
        !activeQuests.some((q) => q.seriesId === mostRecent.seriesId),
    );

  const upcoming = serverLocal
    ? Array.from(seriesMap.values())
        .map((occurrences) => occurrences.reduce((a, b) => (a.createdAt > b.createdAt ? a : b)))
        .filter(
          (mostRecent) =>
            (mostRecent.completed || mostRecent.failed) &&
            mostRecent.recurrenceDays &&
            mostRecent.recurrenceDays.length > 0 &&
            toServerLocalDate(new Date(mostRecent.createdAt), profile?.timezone || "UTC").dateStr !== serverLocal.dateStr,
        )
    : [];

  const handleCommit = async (
    commitment: string,
    linkedToGoal: boolean,
    cadence: CadencePreset,
    customDays: number[],
    priority: QuestPriority,
    role: QuestRole,
  ) => {
    setCommitError(false);
    setShowCommitForm(false);
    soundEngine.playConfirmation();
    const { error: commitErr } = await commitToTodaysQuest(
      commitment,
      linkedToGoal,
      cadence,
      customDays,
      priority,
      linkedToGoal ? profile?.primary_goal ?? undefined : undefined,
      role,
    );
    if (commitErr) {
      setCommitError(true);
      setShowCommitForm(true);
      soundEngine.playError();
      toast({
        title: "Could not create commitment",
        description: commitErr instanceof Error ? commitErr.message : "That didn't go through. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleComplete = async (questId: string) => {
    setCompleteError(false);
    const questTitle = state.quests.find((q) => q.id === questId)?.title;
    await executeCompletionWithUndo({
      questId,
      questTitle,
      dayKey: todayStr ?? undefined,
      completeQuest,
      undoCompletion,
      onError: () => {
        setCompleteError(true);
        soundEngine.playError();
      },
    });
  };

  const handleCancel = (questId: string) => {
    soundEngine.playTap();
    setCancelTargetId(questId);
  };

  const handleConfirmCancel = async () => {
    if (!cancelTargetId) return;
    const id = cancelTargetId;
    setCancelTargetId(null);
    setCancelError(false);
    setCancelling(true);
    soundEngine.playTap();
    const { error: cancelErr } = await cancelQuest(id);
    setCancelling(false);
    if (cancelErr) {
      setCancelError(true);
      soundEngine.playError();
    }
  };

  const handleRescheduleRoutine = async (questId: string, targetDateStr?: string) => {
    soundEngine.playTap();
    const { scheduledFor, error: resErr } = await rescheduleQuest(questId, targetDateStr);
    if (resErr) {
      soundEngine.playError();
      toast({
        title: "Cannot reschedule task",
        description: resErr instanceof Error ? resErr.message : "Please try again.",
        variant: "destructive",
      });
    } else {
      toast({
        title: scheduledFor ? "Routine rescheduled" : "Moved back to Today",
        description: scheduledFor
          ? `Moved to ${scheduledFor}.`
          : "Returned to today's active routines.",
      });
    }
  };

  const handleResumeSeries = async (seriesId: string) => {
    soundEngine.playTap();
    const { error: resErr } = await resumeSeries(seriesId);
    if (resErr) {
      toast({
        title: "Could not resume routine",
        description: "Please try again.",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Routine resumed",
        description: "Daily schedule restored.",
      });
    }
  };

  const handlePauseSeries = async (seriesId: string) => {
    soundEngine.playTap();
    const { error: pauseErr } = await pauseSeries(seriesId);
    if (pauseErr) {
      toast({
        title: "Could not pause routine",
        description: "Please try again.",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Routine paused",
        description: "The recurring routine has been paused for this cycle.",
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

  const completedTodayCount = state.quests.filter(
    (q) =>
      q.completed &&
      todayStr &&
      q.resolvedAt &&
      toLocalDateKey(q.resolvedAt, tz) === todayStr,
  ).length;
  const tasksHeading =
    loading || error
      ? "Tasks"
      : activeQuests.length > 0
        ? `${activeQuests.length} left today`
        : completedFocusToday || completedTodayCount > 0
          ? "All clear today"
          : "Nothing set yet";

  return (
    <div className="max-w-[1120px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8">
      <PageHeader title={tasksHeading} />

      <div className="mt-6 space-y-6">
        {loading ? (
          <div className="space-y-4" aria-label="Loading tasks">
            <div className="h-24 animate-pulse rounded-[20px] bg-muted" />
            <div className="h-24 animate-pulse rounded-[20px] bg-muted" />
          </div>
        ) : error ? (
          <section className="rounded-[20px] border border-border bg-card p-6" aria-label="Tasks unavailable">
            <p className="text-label text-muted-foreground">Your tasks</p>
            <h2 className="mt-2 text-lg font-semibold text-foreground">We couldn’t load your tasks.</h2>
            <p className="mt-2 text-body-md text-muted-foreground">This is usually temporary. You can try again now.</p>
            <Button size="lg" className="mt-4" onClick={() => void reload()}>
              Try again
            </Button>
          </section>
        ) : (
          <>
            {/* NEW COMMITMENT FORM (When toggled open) */}
            {showCommitForm && (
              <div>
                <TodaysCommitment
                  committing={saving}
                  onCommit={handleCommit}
                  onCancel={() => setShowCommitForm(false)}
                  goalLabel={profile?.primary_goal ?? undefined}
                  initialRole={formTargetRole}
                  initialValues={recommitPrefill}
                  completedGoalQuests={goalStats.completed}
                  horizonDays={resolvedHorizonDays}
                  focusAvailable={focusAvailable}
                  routineAvailable={routineAvailable}
                />
                {commitError && (
                  <div
                    role="alert"
                    className="mt-3 rounded-[12px] border border-border bg-muted/60 px-3.5 py-2.5 flex items-center gap-2 text-[13px] font-medium text-foreground"
                  >
                    <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                    <span>That didn’t go through. You can try again.</span>
                  </div>
                )}
              </div>
            )}

            {/* ── Capacity Status & Quick Add (Consolidated from Flutter Obsidian Kinetic Spec) ── */}
            {!showCommitForm && (
              <CapacityMeter
                activeFocusCount={focusQuest || completedFocusToday ? 1 : 0}
                activeRoutineCount={routineQuests.length}
                canAdd={canAddAny}
                onAddPressed={() => {
                  setFormTargetRole(focusAvailable ? "focus" : "routine");
                  setShowCommitForm(true);
                }}
              />
            )}

            {/* ── BALANCED DESKTOP WORKSPACE (Active Quests + Upcoming Schedule) ── */}
            <div className="lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start space-y-6 lg:space-y-0">
              {/* Left Column: Today's Active Quests (Focus + Routines) */}
              <div className={cn("space-y-6", (upcoming.length > 0 || rescheduledQuests.length > 0 || pausedSeries.length > 0) ? "lg:col-span-7" : "lg:col-span-12")}>
                {/* ── SECTION 1: PRIMARY FOCUS (THE DOMINANT SLOT) ── */}
                {(focusQuest || completedFocusToday) && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between px-1">
                      <div className="flex items-center gap-2">
                        <Target className="size-4 text-primary" aria-hidden="true" />
                        <h2 className="text-[13px] font-sans font-semibold text-foreground">
                          Primary Focus
                        </h2>
                      </div>
                      <span className="text-[13px] font-sans font-medium text-muted-foreground">
                        {focusQuest ? "Active" : "Done"}
                      </span>
                    </div>

                    {focusQuest ? (
                      <PrimaryActionPanel
                        quest={focusQuest}
                        completing={saving}
                        onComplete={() => void handleComplete(focusQuest.id)}
                        onEdit={setEditingQuest}
                        onChooseQuest={() => {
                          setFormTargetRole("focus");
                          setShowCommitForm(true);
                        }}
                        completedGoalQuests={goalStats.completed}
                        horizonDays={resolvedHorizonDays}
                      />
                    ) : (
                      <div className="milled-slab rounded-[20px] border border-primary/30 bg-primary/[0.04] p-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left transition-colors">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="size-8 rounded-[12px] bg-primary/10 text-kinetic-ink border border-primary/25 flex items-center justify-center shrink-0">
                            <CheckSquare className="size-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0 text-left">
                            <p className="text-[15px] font-semibold text-foreground truncate">
                              {completedFocusToday.title}
                            </p>
                            <p className="text-[13px] text-muted-foreground mt-0.5">
                              Today&apos;s primary focus commitment is fulfilled.
                            </p>
                          </div>
                        </div>
                        <span className="text-[12px] font-mono font-semibold px-2.5 py-1 rounded-[12px] border border-primary/30 bg-primary/10 text-kinetic-ink shrink-0">
                          ✓ Done for Today
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* ── SECTION 2: SUPPORTING ROUTINES (MAX 5 SLOTS) ── */}
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <Repeat className="size-4 text-muted-foreground" aria-hidden="true" />
                      <h2 className="text-[13px] font-sans font-semibold text-foreground">
                        Supporting Routines
                      </h2>
                    </div>
                    <span className="text-xs font-mono font-medium text-muted-foreground">
                      {routineQuests.length} of {MAX_ROUTINE_SLOTS} active
                    </span>
                  </div>

                  {routineQuests.length > 0 ? (
                    <ul className="divide-y divide-border/50 border-t border-b border-border/50">
                      <AnimatePresence mode="popLayout" initial={false}>
                        {routineQuests.map((quest) => (
                          <QuestCard
                            key={quest.id}
                            quest={quest}
                            completing={saving}
                            onComplete={handleComplete}
                            onEdit={setEditingQuest}
                            onReschedule={(id) => void handleRescheduleRoutine(id)}
                            onCancel={handleCancel}
                            cancelling={cancelling}
                            onPauseSeries={handlePauseSeries}
                            grouped
                          />
                        ))}
                      </AnimatePresence>
                    </ul>
                  ) : null}

                  {/* Open Routine Slot Dashed Row if < MAX_ROUTINE_SLOTS routines */}
                  {routineQuests.length < MAX_ROUTINE_SLOTS && (
                    <div className="rounded-[20px] border border-dashed border-border px-4 py-3 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="size-7 rounded-full border border-border/70 bg-muted/30 text-muted-foreground flex items-center justify-center shrink-0">
                          <Plus className="size-3.5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[13px] sm:text-sm font-medium text-foreground truncate">
                            Add routine ({routineQuests.length + 1} of {MAX_ROUTINE_SLOTS})
                          </p>
                        </div>
                      </div>
                      {!showCommitForm && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setFormTargetRole("routine");
                            setShowCommitForm(true);
                          }}
                          className="rounded-full px-3.5 h-9 text-[13px] shrink-0 font-medium active:scale-[0.98]"
                        >
                          <Plus className="size-3 mr-1" />
                          Add Routine
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                {/* Error notifications */}
                {completeError && (
                  <p className="text-body-sm text-destructive" role="alert">
                    That didn’t go through. You can try again.
                  </p>
                )}
                {cancelError && (
                  <p className="text-body-sm text-destructive" role="alert">
                    That didn’t go through. You can try again.
                  </p>
                )}
              </div>

              {/* Right Column: Scheduled, Rescheduled & Paused Routines */}
              {(upcoming.length > 0 || rescheduledQuests.length > 0 || pausedSeries.length > 0) && (
                <div className="lg:col-span-5 pt-2 lg:pt-0 lg:border-l lg:border-border/50 lg:pl-6 space-y-6">
                  {rescheduledQuests.length > 0 && (
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-[13px] font-sans font-semibold text-muted-foreground flex items-center gap-1.5">
                          <CalendarClock className="size-3.5" aria-hidden="true" />
                          <span>Rescheduled Routines</span>
                        </h3>
                        <span className="text-xs font-mono text-muted-foreground tabular-nums">
                          {rescheduledQuests.length} deferred
                        </span>
                      </div>

                      <ul className="divide-y divide-border/50 border-t border-b border-border/50">
                        {rescheduledQuests.map((quest) => (
                          <li
                            key={quest.id}
                            className="flex items-center justify-between gap-3 py-3 text-[13px]"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="font-medium text-foreground line-clamp-1 break-words text-[13px] sm:text-sm block">
                                {quest.title}
                              </span>
                              <span className="text-[12px] font-mono text-muted-foreground">
                                For {quest.scheduledFor}
                              </span>
                            </div>
                            {activeDay && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={saving || !routineAvailable}
                                onClick={() => void handleRescheduleRoutine(quest.id, activeDay)}
                                className="h-8 px-2.5 text-[13px] rounded-full shrink-0"
                                title={routineAvailable ? "Move back to Today" : "Today's 5 routine slots are full"}
                              >
                                Move to Today
                              </Button>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {upcoming.length > 0 && serverLocal && (
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-[13px] font-sans font-semibold text-muted-foreground">
                          Upcoming Routines
                        </h3>
                        <span className="text-xs font-mono text-muted-foreground tabular-nums">
                          {upcoming.length} scheduled
                        </span>
                      </div>

                      <ul className="divide-y divide-border/50 border-t border-b border-border/50">
                        {upcoming.map((quest) => {
                          const day = nextEligibleDayLabel(quest.recurrenceDays ?? [], serverLocal.weekday);
                          const dayLabel = day === "tomorrow" ? "Tomorrow" : day === "soon" ? "Soon" : `Next: ${day}`;

                          return (
                            <li
                              key={quest.seriesId}
                              className="flex items-center justify-between gap-3 py-3 text-[13px]"
                            >
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <Repeat className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                                <span className="font-medium text-foreground line-clamp-1 break-words text-[13px] sm:text-sm">
                                  {quest.title}
                                </span>
                              </div>

                              <div className="flex items-center gap-2 shrink-0 text-muted-foreground">
                                <span className="font-mono text-[12px] bg-muted/50 px-2.5 py-0.5 rounded-full text-foreground/80">
                                  {dayLabel}
                                </span>
                                {quest.seriesId && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => void handlePauseSeries(quest.seriesId!)}
                                    className="h-8 px-2 text-[13px] text-muted-foreground hover:text-foreground gap-1 active:scale-95 rounded-full"
                                    title="Pause routine"
                                  >
                                    <Pause className="size-3" />
                                    <span className="hidden sm:inline">Pause</span>
                                  </Button>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {pausedSeries.length > 0 && (
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-[13px] font-sans font-semibold text-muted-foreground">
                          Paused Routines
                        </h3>
                        <span className="text-xs font-mono text-muted-foreground tabular-nums">
                          {pausedSeries.length} paused
                        </span>
                      </div>

                      <ul className="divide-y divide-border/50 border-t border-b border-border/50">
                        {pausedSeries.map((quest) => (
                          <li
                            key={quest.seriesId}
                            className="flex items-center justify-between gap-3 py-3 text-[13px]"
                          >
                            <span className="font-medium text-muted-foreground line-clamp-1 break-words text-[13px] sm:text-sm">
                              {quest.title}
                            </span>
                            {quest.seriesId && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={saving}
                                onClick={() => void handleResumeSeries(quest.seriesId!)}
                                className="h-8 px-2.5 text-[13px] gap-1 rounded-full shrink-0"
                              >
                                <Play className="size-3" />
                                <span>Resume</span>
                              </Button>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Edit Task Dialog */}
      <EditTaskDialog
        quest={editingQuest}
        open={Boolean(editingQuest)}
        saving={saving}
        goalLabel={profile?.primary_goal ?? undefined}
        focusAvailable={focusAvailable}
        routineAvailable={routineAvailable}
        todayWeekday={serverLocal?.weekday}
        todayStr={activeDay}
        onOpenChange={(open) => {
          if (!open) setEditingQuest(null);
        }}
        onSave={handleSaveEdit}
      />

      {/* Confirmation Dialog */}
      <AlertDialog open={Boolean(cancelTargetId)} onOpenChange={(open) => { if (!open) setCancelTargetId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete task?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove this task? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep task</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void handleConfirmCancel()}
            >
              Delete task
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckSquare,
  Loader2,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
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
import {
  MAX_FOCUS_SLOTS,
  MAX_ROUTINE_SLOTS,
  nextEligibleDayLabel,
  type CadencePreset,
} from "@/hooks/useDashboardData";
import { getServerLocalDate, toServerLocalDate, type ServerLocalDate } from "@/lib/serverTime";
import { soundEngine } from "@/hooks/useSoundEffects";
import { triggerHaptic } from "@/lib/haptics";
import { toast } from "@/hooks/use-toast";
import {
  executeCompletionWithUndo,
  showRescheduleUndoNotification,
} from "@/lib/completionUndoToast";
import { formatScheduleDayHuman } from "@/lib/schedulePresets";
import { TIS_EASINGS, TIS_SPRINGS } from "@/lib/motion-tokens";
import { cn } from "@/lib/utils";
import { type Quest, type QuestPriority, type QuestRole, getQuestRole } from "@/types/quest";
import { deriveGoalPace, deriveGoalStats, resolveGoalHorizonDays, toLocalDateKey } from "@/lib/trajectory";
import { deriveGoalCompletionEvents } from "@/lib/completionsSync";
import { loadSystemPreferences } from "@/lib/onboardingPreferences";
import { getEffectiveEntitlements, getSubscriptionState } from "@/services/monetizationService";

type TasksZone = "today" | "later";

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
    todayWeekday,
    serverNowMs,
    completions,
    activeQuests,
    completedFocusToday,
    completeQuest,
    undoCompletion,
    cancelQuest,
    deleteSeries,
    updateQuest,
    commitToTodaysQuest,
    pauseSeries,
    resumeSeries,
    rescheduleQuest,
    reload,
  } = useDashboardDataContext();

  const shouldReduceMotion = useReducedMotion();
  const location = useLocation();
  const navigate = useNavigate();

  const [activeZone, setActiveZone] = useState<TasksZone>(() =>
    location.hash === "#rescheduled" ? "later" : "today",
  );
  const [commitError, setCommitError] = useState(false);
  const [completeError, setCompleteError] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: "quest"; id: string; title: string; isSeries: boolean }
    | { kind: "series"; seriesId: string; title: string }
    | null
  >(null);
  const [editingQuest, setEditingQuest] = useState<Quest | null>(null);

  const locationState = location.state as { prefill?: RecommitPrefill; openNewCommitment?: boolean } | null;
  const [recommitPrefill, setRecommitPrefill] = useState<RecommitPrefill | undefined>(
    () => locationState?.prefill,
  );
  const [formTargetRole, setFormTargetRole] = useState<QuestRole | undefined>(recommitPrefill?.role);
  const [showCommitSheet, setShowCommitSheet] = useState(Boolean(recommitPrefill || locationState?.openNewCommitment));

  const focusQuest = activeQuests.find((q) => getQuestRole(q) === "focus");
  const routineQuests = activeQuests.filter((q) => getQuestRole(q) === "routine");
  const focusAvailable = !focusQuest && !completedFocusToday;
  const routineAvailable = routineQuests.length < MAX_ROUTINE_SLOTS;
  const canAddAny = focusAvailable || routineAvailable;
  const maxTotalSlots = MAX_FOCUS_SLOTS + MAX_ROUTINE_SLOTS;
  const usedSlots = (focusQuest || completedFocusToday ? 1 : 0) + routineQuests.length;

  const openCreateSheet = (role?: QuestRole) => {
    soundEngine.playTap();
    triggerHaptic("selection");
    setCommitError(false);
    setRecommitPrefill(undefined);
    setFormTargetRole(role ?? (focusAvailable ? "focus" : "routine"));
    setShowCommitSheet(true);
  };

  const closeCreateSheet = () => {
    setShowCommitSheet(false);
    setCommitError(false);
    setRecommitPrefill(undefined);
  };

  // Dynamically respond to incoming navigation state
  useEffect(() => {
    const s = location.state as { prefill?: RecommitPrefill; openNewCommitment?: boolean } | null;
    if (s?.openNewCommitment || s?.prefill) {
      setCommitError(false);
      if (s.prefill) {
        setRecommitPrefill(s.prefill);
        setFormTargetRole(s.prefill.role);
      } else {
        setRecommitPrefill(undefined);
        setFormTargetRole(focusAvailable ? "focus" : "routine");
      }
      setShowCommitSheet(true);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, navigate, location.pathname, focusAvailable]);

  // Fast-path listener when user triggers new-task shortcut while already on /quests
  useEffect(() => {
    const handleOpenCommitment = () => {
      setCommitError(false);
      setRecommitPrefill(undefined);
      setFormTargetRole(focusAvailable ? "focus" : "routine");
      setShowCommitSheet(true);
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

  const laterCount = rescheduledQuests.length + upcoming.length + pausedSeries.length;

  useEffect(() => {
    if (location.hash !== "#rescheduled") return;
    setActiveZone("later");
    if (loading) return;
    const el = document.getElementById("rescheduled");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [loading, location.hash, rescheduledQuests.length]);

  const handleCommit = async (
    commitment: string,
    linkedToGoal: boolean,
    cadence: CadencePreset,
    customDays: number[],
    priority: QuestPriority,
    role: QuestRole,
  ) => {
    setCommitError(false);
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
      soundEngine.playError();
      toast({
        title: "Could not add task",
        description: commitErr instanceof Error ? commitErr.message : "That didn't go through. Please try again.",
        variant: "destructive",
      });
      return;
    }
    setRecommitPrefill(undefined);
    setShowCommitSheet(false);
    setActiveZone("today");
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
    const quest = state.quests.find((q) => q.id === questId);
    if (!quest) return;
    soundEngine.playTap();
    setDeleteTarget({
      kind: "quest",
      id: quest.id,
      title: quest.title,
      isSeries: Boolean(quest.seriesId),
    });
  };

  const handleDeleteSeries = (seriesId: string, title: string) => {
    soundEngine.playTap();
    setDeleteTarget({ kind: "series", seriesId, title });
  };

  const handleConfirmCancel = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    setCancelError(false);
    setCancelling(true);
    soundEngine.playTap();
    const { error: deleteErr } =
      target.kind === "series"
        ? await deleteSeries(target.seriesId)
        : await cancelQuest(target.id);
    setCancelling(false);
    if (deleteErr) {
      setCancelError(true);
      soundEngine.playError();
      toast({
        title: "Could not delete task",
        description: deleteErr instanceof Error ? deleteErr.message : "Please try again.",
        variant: "destructive",
      });
      return;
    }
    toast({
      title:
        target.kind === "series" || target.isSeries
          ? "Routine deleted"
          : "Task deleted",
      description: target.title,
    });
  };

  const handleRescheduleRoutine = async (questId: string, targetDateStr?: string) => {
    soundEngine.playTap();
    const targetQuest = state.quests.find((q) => q.id === questId);
    const { scheduledFor, error: resErr } = await rescheduleQuest(questId, targetDateStr);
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
        destinationLabel: formatScheduleDayHuman(scheduledFor, activeDay),
        onUndo: async () => {
          if (!activeDay) return;
          const undoRes = await rescheduleQuest(questId, activeDay);
          if (undoRes?.error) {
            toast({
              title: "Could not move back to Today",
              description: undoRes.error instanceof Error ? undoRes.error.message : "Please try again.",
              variant: "destructive",
            });
          }
        },
      });
    } else {
      toast({
        title: "Moved back to Today",
        description: "Returned to today's routines.",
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
        description: "Back on your schedule.",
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
        description: "Paused for now.",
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

  // Dedicated COMPLETE zone (Today) — strictly completion & daily focus; never hosts creation forms
  const completeZone = (
    <section aria-label="Today's tasks" className="space-y-5 sm:space-y-7">
      {/* 1. Primary Focus Slot */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-2">
            <Target className="size-4 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-[14px] font-semibold tracking-tight text-foreground">
              Focus
            </h2>
          </div>
          <span className="text-[12px] font-mono font-medium text-muted-foreground tabular-nums">
            {focusQuest ? "Active" : completedFocusToday ? "Done" : "Open"}
          </span>
        </div>

        {focusQuest ? (
          <PrimaryActionPanel
            quest={focusQuest}
            completing={saving}
            onComplete={() => void handleComplete(focusQuest.id)}
            onEdit={setEditingQuest}
            onChooseQuest={() => openCreateSheet("focus")}
            completedGoalQuests={goalStats.completed}
            horizonDays={resolvedHorizonDays}
          />
        ) : completedFocusToday ? (
          <div className="rounded-[20px] border border-primary/35 bg-primary/10 px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="size-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                <Check className="size-4 stroke-[2.75]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-foreground truncate">
                  {completedFocusToday.title}
                </p>
                <p className="text-[12px] text-muted-foreground mt-0.5">
                  Done for today
                </p>
              </div>
            </div>
            <CheckSquare className="size-4 text-kinetic-ink shrink-0" aria-hidden="true" />
          </div>
        ) : (
          <div className="rounded-[20px] border border-dashed border-border px-5 py-5 flex items-center gap-3">
            <div className="size-8 rounded-full bg-muted text-muted-foreground flex items-center justify-center shrink-0">
              <Target className="size-4" aria-hidden="true" />
            </div>
            <p className="text-[14px] font-medium text-muted-foreground">
              No focus set for today
            </p>
          </div>
        )}
      </div>

      {/* 2. Daily Routines */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-2">
            <Repeat className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
            <h2 className="text-[14px] font-semibold tracking-tight text-foreground">
              Routines
            </h2>
          </div>
          <span className="text-[12px] font-mono font-medium text-muted-foreground tabular-nums">
            {routineQuests.length} of {MAX_ROUTINE_SLOTS}
          </span>
        </div>

        {routineQuests.length > 0 ? (
          <ul className="divide-y divide-border/60 border-t border-b border-border/60">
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
        ) : (
          <div className="border-t border-b border-border/60 py-5 px-1">
            <p className="text-[14px] text-muted-foreground">
              No routines due today
            </p>
          </div>
        )}
      </div>

      {/* 3. Passive Daily Slot Meter (no competing create button) */}
      <CapacityMeter
        activeFocusCount={focusQuest || completedFocusToday ? 1 : 0}
        activeRoutineCount={routineQuests.length}
        canAdd={canAddAny}
        className="border-b-0 pb-0 pt-1"
      />

      {completeError && (
        <p className="text-[13px] text-destructive" role="alert">
          That didn’t go through. You can try again.
        </p>
      )}
      {cancelError && (
        <p className="text-[13px] text-destructive" role="alert">
          That didn’t go through. You can try again.
        </p>
      )}
    </section>
  );

  // Dedicated UPCOMING zone (Later) — rescheduled, upcoming repeating, and paused routines
  const laterZone = (
    <section aria-label="Upcoming and paused routines" className="space-y-7">
      {laterCount === 0 ? (
        <div className="rounded-[20px] border border-dashed border-border px-5 py-8 text-center">
          <CalendarClock className="size-5 text-muted-foreground mx-auto mb-2.5" aria-hidden="true" />
          <p className="text-[15px] font-medium text-foreground">
            Nothing scheduled ahead
          </p>
          <p className="text-[13px] text-muted-foreground mt-1">
            Moved and repeating routines show up here.
          </p>
        </div>
      ) : (
        <>
          {rescheduledQuests.length > 0 && (
            <div id="rescheduled" className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-[14px] font-semibold tracking-tight text-foreground flex items-center gap-2">
                  <CalendarClock className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
                  <span>Rescheduled</span>
                </h2>
                <span className="text-[12px] font-mono text-muted-foreground tabular-nums">
                  {rescheduledQuests.length}
                </span>
              </div>

              <ul className="divide-y divide-border/60 border-t border-b border-border/60">
                {rescheduledQuests.map((quest) => (
                  <li
                    key={quest.id}
                    className="flex items-center justify-between gap-2 py-3 text-[13px]"
                  >
                    <div className="min-w-0 flex-1 pr-1">
                      <span className="font-medium text-foreground line-clamp-1 break-words text-[14px] block">
                        {quest.title}
                      </span>
                      <span className="text-[12px] font-mono text-muted-foreground">
                        {formatScheduleDayHuman(quest.scheduledFor, activeDay)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {activeDay && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={saving || !routineAvailable}
                          onClick={() => void handleRescheduleRoutine(quest.id, activeDay)}
                          className="min-h-[44px] px-3.5 text-[13px] rounded-[12px] gap-1.5 shrink-0"
                          title={routineAvailable ? "Move back to Today" : "Today's 5 routine slots are full"}
                        >
                          <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
                          <span>Today</span>
                        </Button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playTap();
                          setEditingQuest(quest);
                        }}
                        disabled={saving}
                        aria-label={`Edit rescheduled task "${quest.title}"`}
                        title="Edit task"
                        className="size-11 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[12px] text-muted-foreground hover:text-foreground active:scale-[0.98] transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group/btn"
                      >
                        <span className="size-9 rounded-[10px] border border-border/70 bg-muted/40 group-hover/btn:bg-muted group-hover/btn:border-border flex items-center justify-center transition-colors">
                          <Pencil className="size-4" aria-hidden="true" />
                        </span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {upcoming.length > 0 && serverLocal && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-[14px] font-semibold tracking-tight text-foreground flex items-center gap-2">
                  <Repeat className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
                  <span>Upcoming</span>
                </h2>
                <span className="text-[12px] font-mono text-muted-foreground tabular-nums">
                  {upcoming.length}
                </span>
              </div>

              <ul className="divide-y divide-border/60 border-t border-b border-border/60">
                {upcoming.map((quest) => {
                  const day = nextEligibleDayLabel(quest.recurrenceDays ?? [], serverLocal.weekday);
                  const dayLabel = day === "tomorrow" ? "Tomorrow" : day === "soon" ? "Soon" : day;

                  return (
                    <li
                      key={quest.seriesId}
                      className="flex items-center justify-between gap-3 py-3 text-[13px]"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-medium text-foreground line-clamp-1 break-words text-[14px] block">
                          {quest.title}
                        </span>
                        <span className="font-mono text-[12px] text-muted-foreground">
                          {dayLabel}
                        </span>
                      </div>

                      {quest.seriesId && (
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handlePauseSeries(quest.seriesId!)}
                            className="min-h-[44px] px-3.5 text-[13px] text-foreground gap-1.5 active:scale-[0.98] rounded-[12px] shrink-0"
                            title="Pause routine"
                          >
                            <Pause className="size-3.5 shrink-0" aria-hidden="true" />
                            <span>Pause</span>
                          </Button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSeries(quest.seriesId!, quest.title)}
                            disabled={saving || cancelling}
                            aria-label={`Delete routine "${quest.title}"`}
                            title="Delete routine"
                            className="size-11 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[12px] text-muted-foreground hover:text-destructive active:scale-[0.98] transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group/btn"
                          >
                            <span className="size-9 rounded-[10px] border border-border/70 bg-muted/40 group-hover/btn:bg-destructive/10 group-hover/btn:border-destructive/40 flex items-center justify-center transition-colors">
                              <Trash2 className="size-4" aria-hidden="true" />
                            </span>
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {pausedSeries.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-[14px] font-semibold tracking-tight text-foreground">
                  Paused
                </h2>
                <span className="text-[12px] font-mono text-muted-foreground tabular-nums">
                  {pausedSeries.length}
                </span>
              </div>

              <ul className="divide-y divide-border/60 border-t border-b border-border/60">
                {pausedSeries.map((quest) => (
                  <li
                    key={quest.seriesId}
                    className="flex items-center justify-between gap-3 py-3 text-[13px]"
                  >
                    <span className="font-medium text-muted-foreground line-clamp-1 break-words text-[14px]">
                      {quest.title}
                    </span>
                    {quest.seriesId && (
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={saving}
                          onClick={() => void handleResumeSeries(quest.seriesId!)}
                          className="min-h-[44px] px-3.5 text-[13px] gap-1.5 rounded-[12px] shrink-0 active:scale-[0.98]"
                        >
                          <Play className="size-3.5 shrink-0" aria-hidden="true" />
                          <span>Resume</span>
                        </Button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSeries(quest.seriesId!, quest.title)}
                          disabled={saving || cancelling}
                          aria-label={`Delete routine "${quest.title}"`}
                          title="Delete routine"
                          className="size-11 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[12px] text-muted-foreground hover:text-destructive active:scale-[0.98] transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group/btn"
                        >
                          <span className="size-9 rounded-[10px] border border-border/70 bg-muted/40 group-hover/btn:bg-destructive/10 group-hover/btn:border-destructive/40 flex items-center justify-center transition-colors">
                            <Trash2 className="size-4" aria-hidden="true" />
                          </span>
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );

  return (
    <div className="max-w-[1120px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-4 pb-28 sm:pt-8 md:pb-24">
      <PageHeader title={tasksHeading} />

      <div className="-mt-3 space-y-6">
        {loading ? (
          <div
            className="min-h-[54dvh] flex items-center justify-center"
            role="status"
            aria-busy="true"
            aria-label="Loading tasks"
          >
            <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
            <span className="sr-only">Loading tasks</span>
          </div>
        ) : error ? (
          <section className="rounded-[20px] border border-border bg-card p-6" aria-label="Tasks unavailable">
            <h2 className="text-lg font-semibold text-foreground">We couldn’t load your tasks.</h2>
            <p className="mt-2 text-[14px] text-muted-foreground">This is usually temporary. You can try again now.</p>
            <Button size="lg" className="mt-4 min-h-[44px] gap-2" onClick={() => void reload()}>
              <RotateCcw className="size-4 shrink-0" aria-hidden="true" />
              <span>Try again</span>
            </Button>
          </section>
        ) : (
          <>
            {/* Mobile spatial switcher: Complete (Today) vs Upcoming (Later) — unified pill slider */}
            <SegmentedControl
              layoutId="tasksZoneSegment"
              ariaLabel="Task sections"
              value={activeZone}
              onChange={(next) => {
                if (activeZone !== next) {
                  soundEngine.playTap();
                  triggerHaptic("selection");
                  setActiveZone(next);
                }
              }}
              className="lg:hidden"
              options={[
                { value: "today", label: "Today", count: activeQuests.length },
                { value: "later", label: "Later", count: laterCount },
              ]}
            />

            {/* Mobile: One dedicated zone on screen at a time (smooth horizontal glide) */}
            <div className="lg:hidden overflow-x-clip">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeZone}
                  role="tabpanel"
                  aria-label={activeZone === "today" ? "Today" : "Later"}
                  initial={
                    shouldReduceMotion
                      ? false
                      : { opacity: 0, x: activeZone === "today" ? -16 : 16 }
                  }
                  animate={{ opacity: 1, x: 0 }}
                  exit={
                    shouldReduceMotion
                      ? { opacity: 0 }
                      : { opacity: 0, x: activeZone === "today" ? -12 : 12 }
                  }
                  transition={{ duration: 0.16, ease: TIS_EASINGS.exitDecel }}
                >
                  {activeZone === "today" ? completeZone : laterZone}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Desktop: Permanent two-column spatial split (Complete left | Later right) */}
            <div className="hidden lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start">
              <div className="lg:col-span-7">{completeZone}</div>
              <div className="lg:col-span-5 lg:border-l lg:border-border/60 lg:pl-8">
                <div className="mb-4 flex items-center justify-between">
                  <span className="text-[13px] font-mono font-medium text-muted-foreground">
                    Later
                  </span>
                  {laterCount > 0 && (
                    <span className="text-[12px] font-mono text-muted-foreground tabular-nums">
                      {laterCount} scheduled
                    </span>
                  )}
                </div>
                {laterZone}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Dedicated CREATE Zone — Fixed bottom-right thumb anchor (never stacked above/below completing) */}
      {!loading && !error && (
        <div
          className="fixed right-5 z-30 md:right-6 md:bottom-6 bottom-[calc(86px+env(safe-area-inset-bottom,0px))]"
          data-prevent-swipe
        >
          <Button
            type="button"
            disabled={!canAddAny}
            onClick={() => openCreateSheet()}
            aria-label={canAddAny ? "Create new task" : `All ${maxTotalSlots} daily slots are full`}
            className={cn(
              "min-h-[48px] h-12 rounded-full px-5 gap-2 text-[15px] font-semibold tracking-tight transition-transform duration-150 active:scale-[0.98]",
              canAddAny
                ? "bg-primary hover:bg-primary-hover text-primary-foreground shadow-elevated cursor-pointer"
                : "bg-muted text-muted-foreground border border-border opacity-100 cursor-not-allowed",
            )}
          >
            {canAddAny ? (
              <>
                <Plus className="size-4.5 stroke-[2.5]" aria-hidden="true" />
                <span>New</span>
              </>
            ) : (
              <span className="font-mono text-[13px] tabular-nums">
                {usedSlots}/{maxTotalSlots} full
              </span>
            )}
          </Button>
        </div>
      )}

      {/* Dedicated CREATE Surface — Bottom sheet on mobile, right-anchored side sheet on desktop */}
      <DialogPrimitive.Root
        open={showCommitSheet}
        onOpenChange={(open) => {
          if (!open && !saving) closeCreateSheet();
        }}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-background/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content
            aria-labelledby="todays-commitment-heading"
            className={cn(
              "fixed z-50 bg-card border-border overflow-y-auto overscroll-contain focus:outline-none",
              "inset-x-0 bottom-0 max-h-[90dvh] rounded-t-[24px] border-t px-5 pt-3 pb-[calc(20px+env(safe-area-inset-bottom,0px))]",
              "md:inset-y-0 md:right-0 md:left-auto md:w-[440px] md:max-h-none md:rounded-l-[24px] md:rounded-tr-none md:border-l md:border-t-0 md:p-6",
              "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:duration-200 data-[state=closed]:duration-150",
              "data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom",
              "md:data-[state=open]:slide-in-from-right md:data-[state=closed]:slide-out-to-right",
            )}
          >
            <DialogPrimitive.Title className="sr-only">New task</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              Add today&apos;s focus or a daily routine.
            </DialogPrimitive.Description>

            {/* Mobile drag-handle visual cue */}
            <div className="md:hidden flex justify-center pb-3" aria-hidden="true">
              <span className="h-1 w-9 rounded-full bg-muted-foreground/30" />
            </div>

            {/* Naked dismiss X (Apple HIG aligned, 44x44 tap target, no box) */}
            <DialogPrimitive.Close
              disabled={saving}
              aria-label="Close new task sheet"
              className="absolute right-3 top-5 md:right-4 md:top-4 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none cursor-pointer"
            >
              <X className="size-5" aria-hidden="true" />
            </DialogPrimitive.Close>

            <TodaysCommitment
              embedded
              committing={saving}
              onCommit={handleCommit}
              onCancel={closeCreateSheet}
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
                className="mt-4 rounded-[12px] border border-border bg-muted/60 px-3.5 py-2.5 flex items-center gap-2 text-[13px] font-medium text-foreground"
              >
                <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                <span>That didn’t go through. You can try again.</span>
              </div>
            )}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      {/* Edit Task Dialog */}
      <EditTaskDialog
        quest={editingQuest}
        open={Boolean(editingQuest)}
        saving={saving}
        goalLabel={profile?.primary_goal ?? undefined}
        focusAvailable={focusAvailable}
        routineAvailable={routineAvailable}
        todayWeekday={todayWeekday ?? serverLocal?.weekday}
        todayStr={activeDay}
        onOpenChange={(open) => {
          if (!open) setEditingQuest(null);
        }}
        onSave={handleSaveEdit}
        onDelete={(quest) => handleCancel(quest.id)}
      />

      {/* Confirmation Dialog */}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-[20px] p-5 sm:p-6">
          <AlertDialogHeader className="text-left space-y-1.5">
            <AlertDialogTitle>
              {deleteTarget && (deleteTarget.kind === "series" || deleteTarget.isSeries)
                ? "Delete routine?"
                : "Delete task?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget && (deleteTarget.kind === "series" || deleteTarget.isSeries)
                ? `Remove "${deleteTarget.title}" and stop future repeats? Past completions stay in your record.`
                : deleteTarget
                  ? `Remove "${deleteTarget.title}"? This can’t be undone.`
                  : "Remove this task? This can’t be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="grid grid-cols-2 gap-2.5">
            <AlertDialogCancel className="min-h-[44px] rounded-[12px] whitespace-nowrap">Keep</AlertDialogCancel>
            <AlertDialogAction
              className="min-h-[44px] rounded-[12px] bg-destructive text-destructive-foreground hover:bg-destructive/90 whitespace-nowrap"
              onClick={() => void handleConfirmCancel()}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

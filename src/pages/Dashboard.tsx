import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, CalendarClock, Check, CheckCircle2, ChevronRight, History, Loader2, Pencil, Settings, Sparkles, Target, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { FirstLaunchState } from "@/components/dashboard/FirstLaunchState";
import { AppTour } from "@/components/onboarding/AppTour";
import { PrimaryActionPanel } from "@/components/dashboard/PrimaryActionPanel";
import { RecoveryState } from "@/components/dashboard/RecoveryState";
import { DailyClosureCard } from "@/components/dashboard/DailyClosureCard";
import { EditTaskDialog, type EditTaskUpdates } from "@/components/quests/EditTaskDialog";
import { useAuth } from "@/hooks/useAuth";
import { useDashboardDataContext } from "@/providers/DashboardDataProvider";
import { isQuestResolvedToday, MAX_ROUTINE_SLOTS } from "@/hooks/useDashboardData";
import { toast } from "@/hooks/use-toast";
import {
  deriveGoalPace,
  deriveGoalStats,
  resolveGoalHorizonDays,
  toLocalDateKey,
} from "@/lib/trajectory";
import { deriveGoalCompletionEvents } from "@/lib/completionsSync";
import { executeCompletionWithUndo } from "@/lib/completionUndoToast";
import { deriveInsights } from "@/lib/insights";
import { deriveGuidance } from "@/lib/guidance";
import { triggerHaptic } from "@/lib/haptics";
import {
  clearPendingOnboardingStorage,
  loadSystemPreferences,
  verifyIsNewAccount,
} from "@/lib/onboardingPreferences";
import { soundEngine } from "@/hooks/useSoundEffects";
import { TIS_SPRINGS, TIS_EASINGS } from "@/lib/motion-tokens";
import { type Quest, getQuestRole } from "@/types/quest";
import {
  BILLING_LIVE,
  dismissTrialBanner,
  getEffectiveEntitlements,
  getSubscriptionState,
  startReverseTrial,
} from "@/services/monetizationService";

interface SecondaryQuestItemProps {
  quest: Quest;
  completing: boolean;
  onComplete: (questId: string) => void;
  onEdit: (quest: Quest) => void;
  onReschedule: (questId: string) => void;
}

function SecondaryQuestItem({ quest, completing, onComplete, onEdit, onReschedule }: SecondaryQuestItemProps) {
  const [completionStage, setCompletionStage] = useState<"idle" | "complete">("idle");
  const shouldReduceMotion = useReducedMotion();
  const isCompleted = completionStage !== "idle";

  const handleMarkComplete = () => {
    if (completing || completionStage !== "idle") return;
    triggerHaptic("success");
    soundEngine.playSuccess();
    if (shouldReduceMotion) {
      onComplete(quest.id);
      return;
    }
    setCompletionStage("complete");
    setTimeout(() => {
      onComplete(quest.id);
    }, 200);
  };

  return (
    <motion.li
      layout
      initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
      animate={
        completionStage === "complete" && !shouldReduceMotion
          ? {
              scale: 0.96,
              x: 24,
              y: -4,
              opacity: 0,
              transition: {
                duration: 0.20,
                ease: TIS_EASINGS.exitDecel,
              },
            }
          : { scale: 1, x: 0, opacity: 1, y: 0 }
      }
      exit={
        shouldReduceMotion
          ? { opacity: 0 }
          : {
              scale: 0.96,
              x: 24,
              y: -4,
              opacity: 0,
              transition: { duration: 0.20, ease: TIS_EASINGS.exitDecel },
            }
      }
      transition={{
        layout: TIS_SPRINGS.settle,
      }}
      className={cn(
        "isolate flex items-center justify-between gap-2.5 sm:gap-3 px-1 sm:px-2 py-3.5 text-body-sm transition-colors duration-150 overflow-hidden",
        completionStage !== "idle" && "bg-kinetic/10 rounded-xl px-3",
      )}
    >
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        {/* Circular touch-friendly completion ring (44x44px Fitts envelope) */}
        <div className="relative -m-2.5 p-2.5 touch-target flex items-center justify-center shrink-0">
          <button
            type="button"
            onClick={handleMarkComplete}
            disabled={completing || isCompleted}
            aria-label={`Mark task "${quest.title}" as complete`}
            className={cn(
              "size-6 shrink-0 rounded-full border-[1.5px] transition-colors duration-150 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-90 cursor-pointer",
              isCompleted
                ? "border-primary bg-primary text-primary-foreground scale-105"
                : "border-muted-foreground/45 bg-transparent text-transparent hover:border-primary hover:text-kinetic-ink",
            )}
          >
            {completing && !isCompleted ? (
              <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden="true" />
            ) : isCompleted ? (
              <Check className="size-3.5 stroke-[3] animate-in zoom-in-75 duration-200" aria-hidden="true" />
            ) : (
              <Check className="size-3.5 stroke-[2]" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="min-w-0 flex-1 space-y-0.5">
          <p className={cn("text-foreground font-semibold tracking-tight break-words leading-snug text-[13px] sm:text-sm", isCompleted && "line-through text-muted-foreground font-normal")}>
            {quest.title}
          </p>
          <div className="flex items-center gap-1.5 text-[13px] text-muted-foreground truncate">
            <span>{quest.seriesId ? "Daily routine" : "Routine"}</span>
            {quest.linkedToGoal && quest.goalName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 truncate max-w-[180px]">
                  <Target className="size-2.5 text-kinetic-ink shrink-0" aria-hidden="true" />
                  <span className="truncate">{quest.goalName}</span>
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-1 shrink-0">
        <button
          type="button"
          onClick={() => {
            soundEngine.playTap();
            onReschedule(quest.id);
          }}
          disabled={completing || isCompleted}
          aria-label={`Reschedule "${quest.title}" to tomorrow`}
          title="Reschedule to tomorrow"
          className="size-11 sm:size-9 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-xl text-muted-foreground/70 hover:text-foreground hover:bg-muted/60 active:scale-[0.97] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CalendarClock className="size-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playTap();
            onEdit(quest);
          }}
          disabled={completing || isCompleted}
          aria-label={`Edit task "${quest.title}"`}
          title="Edit task"
          className="size-11 sm:size-9 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-xl text-muted-foreground/70 hover:text-foreground hover:bg-muted/60 active:scale-[0.97] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Pencil className="size-4" aria-hidden="true" />
        </button>

        <Button
          size="sm"
          variant="ghost"
          className={cn(
            "hidden sm:inline-flex min-h-9 px-3 hover:bg-muted/70 text-[13px] font-medium transition-colors rounded-md active:scale-[0.98]",
            isCompleted ? "text-kinetic-ink font-semibold" : "text-muted-foreground hover:text-foreground",
          )}
          disabled={completing || isCompleted}
          onClick={handleMarkComplete}
        >
          {isCompleted ? "Done" : "Complete"}
        </Button>
      </div>
    </motion.li>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, profile, profileLoading, profileError, fetchProfile } = useAuth();
  const {
    state,
    loading,
    error,
    saving,
    activeQuests,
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
      <div className="w-full px-5 sm:px-6 lg:px-8 pt-2 pb-2 sm:py-6">
        <section className="milled-slab rounded-[20px] border border-border bg-card p-7" aria-label="Loading">
          <div className="h-3 w-24 animate-pulse rounded bg-muted" />
          <div className="mt-4 h-7 w-3/5 animate-pulse rounded bg-muted" />
        </section>
      </div>
    );
  }

  if (profileError || !profile) {
    return (
      <div className="w-full px-5 sm:px-6 lg:px-8 pt-2 pb-2 sm:py-6">
        <section
          className="milled-slab rounded-[20px] border border-border bg-card p-7"
          aria-label="Profile unavailable"
        >
          <p className="text-label text-muted-foreground">Your system</p>
          <h2 className="mt-2 text-lg font-semibold text-foreground">
            We couldn’t load your profile.
          </h2>
          <p className="mt-2 text-body-md text-muted-foreground">
            This is usually temporary. You can try again now.
          </p>
          <Button
            size="lg"
            className="mt-4 rounded-[12px] min-h-[44px] px-5 py-2.5 font-medium tracking-tight bg-primary hover:bg-primary-hover text-primary-foreground transition-colors duration-150 active:scale-[0.98]"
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
      <div className="w-full px-5 sm:px-6 lg:px-8 pt-2 pb-2 sm:py-6">
        <section
          className="milled-slab rounded-[20px] border border-border bg-card p-7"
          aria-label="Progress unavailable"
        >
          <p className="text-label text-muted-foreground">Your system</p>
          <h2 className="mt-2 text-lg font-semibold text-foreground">
            We couldn’t load your progress.
          </h2>
          <p className="mt-2 text-body-md text-muted-foreground">
            This is usually temporary. You can try again now.
          </p>
          <Button
            size="lg"
            className="mt-4 rounded-[12px] min-h-[44px] px-5 py-2.5 font-medium tracking-tight bg-primary hover:bg-primary-hover text-primary-foreground transition-colors duration-150 active:scale-[0.98]"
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
  const activeHorizonDays = resolveGoalHorizonDays({
    preferredHorizonDays: systemPrefs?.horizonDays,
    entitlementHorizonDays: entitlements.horizonDays,
    hasProAccess: entitlements.hasProAccess,
  });
  const goalStartDate =
    profile?.primary_goal_start_date ||
    systemPrefs?.goalStartDate ||
    (profile?.created_at ? toLocalDateKey(profile.created_at, tz) : todayStr) ||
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

  const hour = new Date().getHours();

  const completedToday = safeQuests.filter((q) =>
    todayStr ? isQuestResolvedToday(q, todayStr, tz) : q.completed
  ).length;

  const goalStats = deriveGoalStats(safeQuests, profile?.primary_goal);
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
  const finishDeltaLabel =
    pace?.paceStatus === "complete"
      ? "Goal completed"
      : horizonExtensionDays > 0
        ? `Moved +${horizonExtensionDays} ${horizonExtensionDays === 1 ? "day" : "days"}`
        : pace?.isEarlyArrival
          ? earlyDays > 0
            ? `${earlyDays} ${earlyDays === 1 ? "day" : "days"} early`
            : "Ahead of target"
          : "On your date";

  const activeFocus = primaryFocusQuest;
  const activeRoutines = routineQuests;
  const bufferMentorNote = pace
    ? pace.paceStatus === "complete"
      ? "Goal complete. View your full record on Journey."
      : horizonExtensionDays > 0
        ? `Your finish moved to ${projectedFinish}. One task today holds it.`
        : bufferDaysRemaining > 0
          ? `${bufferDaysRemaining} flex ${bufferDaysRemaining === 1 ? "day" : "days"} left. One task today keeps ${projectedFinish}.`
          : `0 flex days left. One task today holds ${projectedFinish}.`
    : null;
  const topMentorSignal = bufferMentorNote || guidance[0]?.text || insights[0]?.observation;
  const greetingName = name !== "there" ? name : systemPrefs?.signatureName || "";

  return (
    <motion.div
      initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="w-full px-5 sm:px-6 lg:px-8 pt-2 pb-2 sm:py-6 isolate"
    >
      <AppTour />

      {/* ── 1. TRAJECTORY HEADER & STATUS ── */}
      <header className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-border/60">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {greetingName ? `Today's Trajectory, ${greetingName}` : "Today's Trajectory"}
          </h1>
          <p className="text-xs text-muted-foreground flex flex-wrap items-center gap-1.5 font-mono mt-1">
            <span>{todayDateFormatted}</span>
            <span className="text-muted-foreground/40" aria-hidden="true">/</span>
            <span className="tabular-nums">Day {elapsedDays} of {resolvedHorizonDays}</span>
          </p>
        </div>

        {/* Quiet Commitment Capacity Pill + 1-Click Utility Links (3-Click Rule) */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[12px] border border-border bg-card text-[12px] font-mono font-medium text-foreground tabular-nums">
            <span
              className={cn(
                "size-2 rounded-full shrink-0",
                activeFocus ? "bg-primary" : completedFocusToday ? "bg-primary" : "bg-muted-foreground/30",
              )}
              aria-hidden="true"
            />
            <span className="whitespace-nowrap">
              {activeFocus ? "1 Focus" : completedFocusToday ? "1 Focus (Done)" : "0 Focus"}
            </span>
            <span className="text-muted-foreground/50">/</span>
            <span className="text-muted-foreground whitespace-nowrap">{activeRoutines.length}/5 Routines</span>
          </div>

          <Link
            to="/profile/history"
            aria-label="Open task history"
            title="Task History"
            className="size-10 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-border/80 bg-card text-muted-foreground hover:text-foreground transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <History className="size-4" aria-hidden="true" />
          </Link>
          <Link
            to="/profile/settings"
            aria-label="Open settings"
            title="Settings"
            className="size-10 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-border/80 bg-card text-muted-foreground hover:text-foreground transition-colors active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Settings className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </header>

      {/* Model 1 Factual, Dismissible 14-Day Reverse Trial Banner */}
      {showTrialBanner && (
        <div
          role="region"
          aria-label="Early Access Pro preview status"
          className={cn(
            "mt-4 rounded-[12px] border px-4 py-2.5 flex items-center justify-between gap-3 text-[13px]",
            reverseTrial.inReminderWindow
              ? "border-primary/40 bg-primary/10 text-foreground"
              : "border-border bg-card text-muted-foreground"
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="size-4 text-kinetic-ink shrink-0" aria-hidden="true" />
            <p className="leading-snug">
              {reverseTrial.isExpired ? (
                !BILLING_LIVE ? (
                  <>
                    <strong className="text-foreground font-semibold">14-day Pro preview ended.</strong>{" "}
                    Early Access remains unlocked at $0 while live store billing is offline.{" "}
                    <Link to="/subscription" className="text-kinetic-ink underline underline-offset-2 font-medium">
                      View plans
                    </Link>
                  </>
                ) : (
                  <>
                    <strong className="text-foreground font-semibold">14-day Pro preview ended.</strong>{" "}
                    Your Free plan includes 1 Focus, 5 Routines, and the ±10% cone on a 30-day cycle.{" "}
                    <Link to="/subscription" className="text-kinetic-ink underline underline-offset-2 font-medium">
                      Upgrade
                    </Link>
                  </>
                )
              ) : (
                <>
                  <strong className="text-foreground font-semibold">
                    {reverseTrial.daysRemaining} {reverseTrial.daysRemaining === 1 ? "day" : "days"} left in your 14-day Pro preview.
                  </strong>{" "}
                  {reverseTrial.inReminderWindow
                    ? "Includes 90-day horizons, Mentor auto-rebalance & Pause Mode. Free tier keeps 1 Focus + 5 Routines on a 30-day cycle."
                    : "All Pro features are active with no card required."}{" "}
                  <Link to="/subscription" className="text-kinetic-ink underline underline-offset-2 font-medium">
                    Compare plans
                  </Link>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSubState(dismissTrialBanner())}
            aria-label="Dismiss preview notice"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-muted-foreground hover:text-foreground rounded-lg transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* ── 2. CONNECTED DAILY WORKSPACE (Workflow: Actions on Left / Context & Guidance on Right) ── */}
      <div className="mt-6 lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start space-y-6 lg:space-y-0">
        {/* Left Column: Today's Actions (Primary Focus + Supporting Routines) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Primary Focus Slot */}
          {loading ? (
            <section className="rounded-xl border border-border/80 bg-card p-6 milled-slab" aria-label="Loading today’s focus">
              <div className="h-3 w-24 animate-pulse rounded bg-muted" />
              <div className="mt-4 h-7 w-3/5 animate-pulse rounded bg-muted" />
            </section>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              {activeFocus ? (
                <motion.div
                  key={activeFocus.id}
                  initial={{ opacity: 0, y: 8, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.985 }}
                  transition={TIS_SPRINGS.settle}
                  className="isolate"
                >
                  <PrimaryActionPanel
                    quest={activeFocus}
                    completing={saving}
                    onComplete={() => void handleComplete(activeFocus.id)}
                    onEdit={setEditingQuest}
                    onChooseQuest={chooseQuest}
                    completedGoalQuests={goalStats.completed}
                    horizonDays={pace?.targetCycleQuests ?? activeHorizonDays}
                  />
                  {completeError && (
                    <div
                      role="alert"
                      className="mt-3 rounded-[12px] border border-border bg-muted/60 px-3.5 py-2.5 flex items-center gap-2 text-[13px] font-medium text-foreground"
                    >
                      <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                      <span>That didn’t go through. You can try again.</span>
                    </div>
                  )}
                </motion.div>
              ) : completedFocusToday ? (
                <motion.div
                  key="focus-completed-card"
                  initial={{ opacity: 0, y: 8, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.985 }}
                  transition={TIS_SPRINGS.settle}
                  className="isolate rounded-[20px] milled-slab p-5 sm:p-7 border border-primary/35 bg-primary/[0.04]"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex size-7 items-center justify-center rounded-[12px] bg-primary/10 text-kinetic-ink border border-primary/25">
                      <CheckCircle2 className="size-4" aria-hidden="true" />
                    </span>
                    <p className="text-xs font-mono font-medium text-kinetic-ink">
                      Primary focus locked
                    </p>
                  </div>
                  <h2 className="mt-3 text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                    {completedFocusToday.title}
                  </h2>
                  <p className="mt-1.5 text-[13px] sm:text-sm text-muted-foreground">
                    Today&apos;s non-negotiable anchor is complete. Proceed with your supporting routines below or conclude your session.
                  </p>
                </motion.div>
              ) : activeRoutines.length > 0 ? (
                <motion.div
                  key="focus-slot-open-card"
                  initial={{ opacity: 0, y: 8, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.985 }}
                  transition={TIS_SPRINGS.settle}
                  className="isolate rounded-[20px] border border-dashed border-primary/30 bg-primary/[0.02] p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <span className="text-xs font-mono font-medium text-primary">
                      Primary focus open
                    </span>
                    <h2 className="text-base sm:text-lg font-bold tracking-tight text-foreground mt-0.5">
                      Anchor today with one decisive commitment
                    </h2>
                    <p className="text-[13px] text-muted-foreground mt-0.5 max-w-lg">
                      Your routines are active below. Set your primary milestone to establish deterministic forward momentum.
                    </p>
                  </div>
                  <Button
                    onClick={chooseQuest}
                    className="rounded-[12px] px-5 py-2.5 min-h-[44px] text-[13px] font-medium tracking-tight shrink-0 bg-primary hover:bg-primary-hover text-primary-foreground transition-colors duration-150 active:scale-[0.98] whitespace-nowrap"
                  >
                    Commit to Focus
                    <ChevronRight className="size-3.5 ml-1" />
                  </Button>
                </motion.div>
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

          {/* Supporting Routines (Directly following today's primary focus) */}
          <section aria-labelledby="supporting-routines-heading" className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <h2 id="supporting-routines-heading" className="text-[13px] font-sans font-semibold text-muted-foreground">
                  Supporting Routines ({activeRoutines.length} of 5)
                </h2>
                <span className="text-[13px] text-muted-foreground hidden sm:inline">/ Tap to complete</span>
              </div>
              <Link to="/quests" className="text-[13px] font-medium text-primary hover:underline whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md">
                Manage routines →
              </Link>
            </div>

            {activeRoutines.length > 0 ? (
              <ul className="divide-y divide-border/50 border-t border-b border-border/50">
                <AnimatePresence mode="popLayout" initial={false}>
                  {activeRoutines.map((routine) => (
                    <SecondaryQuestItem
                      key={routine.id}
                      quest={routine}
                      completing={saving}
                      onComplete={handleComplete}
                      onEdit={setEditingQuest}
                      onReschedule={(id) => void handleRescheduleRoutine(id)}
                    />
                  ))}
                </AnimatePresence>
              </ul>
            ) : activeFocus ? (
              <div className="rounded-2xl border border-dashed border-border/70 px-4 py-3.5 flex items-center justify-between gap-3 text-[13px]">
                <div>
                  <p className="font-medium text-foreground">No supporting routines active today</p>
                  <p className="text-muted-foreground mt-0.5">Add regular routines to reinforce daily habits alongside your focus.</p>
                </div>
                <Link to="/quests" className="text-kinetic-ink font-semibold hover:underline shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md">
                  Add routine
                </Link>
              </div>
            ) : null}
          </section>
        </div>

        {/* Right Column: Borderless Telemetry Rail & Left-Accented Mentor Callout */}
        <div className="lg:col-span-5 space-y-6 lg:border-l lg:border-border/50 lg:pl-6">
          <aside
            aria-label="Goal projection and safety buffer"
            className="divide-y divide-border/50 border-y border-border/50 lg:border-t-0"
          >
            {/* Metric 1: Projected Finish Hero */}
            <div className="py-4 first:pt-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-muted-foreground">
                  Projected finish
                </span>
                <Link
                  to="/journey"
                  className="text-kinetic-ink text-[13px] font-medium hover:underline inline-flex items-center gap-0.5 min-h-[44px] -my-2 shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
                >
                  <span>View curve</span>
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
              <div className="font-mono text-[40px] leading-none font-semibold tracking-tight text-foreground tabular-nums">
                {projectedFinish}
              </div>
              <p
                className={cn(
                  "text-[13px] font-medium leading-snug pt-0.5",
                  pace?.paceStatus === "complete" || pace?.isEarlyArrival
                    ? "text-kinetic-ink"
                    : "text-muted-foreground",
                )}
              >
                {finishDeltaLabel}
              </p>
            </div>

            {/* Metric 2: Safety Buffer Dots (exact count == bufferDaysTotal) */}
            <div className="py-4 space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[13px] font-medium text-muted-foreground">
                  Safety buffer
                </span>
                <span className="font-mono text-[13px] font-semibold text-kinetic-ink tabular-nums">
                  {bufferDaysRemaining} flex {bufferDaysRemaining === 1 ? "day" : "days"} left
                </span>
              </div>
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="img"
                aria-label={`${bufferDaysRemaining} of ${bufferDaysTotal} flex buffer days remaining`}
              >
                {Array.from({ length: bufferDaysTotal }, (_, index) => {
                  const isFilled = index < bufferDaysRemaining;
                  return (
                    <span
                      key={index}
                      className={cn(
                        "size-2 rounded-full transition-colors",
                        isFilled ? "bg-kinetic" : "bg-muted-foreground/25",
                      )}
                    />
                  );
                })}
              </div>
            </div>

            {/* Metric 3: Horizon Cycle Progress */}
            <div className="py-4 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[13px] font-medium text-muted-foreground">
                  Cycle progress
                </span>
                <span className="font-mono text-[13px] font-semibold text-foreground tabular-nums">
                  {elapsedDays} / {resolvedHorizonDays} days
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full w-full origin-left bg-kinetic rounded-full transition-transform duration-500 ease-smooth"
                  style={{
                    transform: `scaleX(${Math.min(100, Math.round((elapsedDays / Math.max(1, resolvedHorizonDays)) * 100)) / 100})`,
                  }}
                />
              </div>
            </div>
          </aside>

          {/* Editorial Left-Accent Mentor Signal (No Outer Card Box) */}
          {topMentorSignal && (
            <aside
              aria-label="Mentor Advisory Note"
              className="border-l-2 border-kinetic-ink pl-3.5 py-1 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-kinetic-ink">
                  Mentor Note
                </p>
                <p className="text-[13px] text-foreground/90 mt-0.5 leading-relaxed line-clamp-2">
                  {topMentorSignal}
                </p>
              </div>
              <Link
                to="/mentor"
                className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-[12px] bg-secondary hover:bg-secondary/80 text-[13px] font-medium text-foreground shrink-0 active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>Review</span>
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </Link>
            </aside>
          )}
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
  );
}

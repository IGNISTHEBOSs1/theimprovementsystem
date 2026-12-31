import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarOff,
  Check,
  ChevronDown,
  EyeOff,
  Loader2,
  MessageSquare,
  Pause,
  Play,
  RotateCcw,
  X,
} from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { AutoRebalanceModal } from "@/components/mentor/AutoRebalanceModal";
import { InsightVisual } from "@/components/mentor/InsightVisual";
import { useAuth } from "@/hooks/useAuth";
import { useDashboardDataContext } from "@/providers/DashboardDataProvider";
import { deriveGuideFeed, type GuideFeedItem } from "@/lib/guidance";
import {
  reconstructGuideEvidence,
  type DateRange,
  type GuideContextOptions,
  type GuideEvidenceBundle,
} from "@/lib/guideEvidence";
import { buildGuideVisualSpec } from "@/lib/guideVisuals";
import {
  GUIDE_FEEDBACK_UPDATED_EVENT,
  addIgnoredStretch,
  clearDismissedInsights,
  dismissGuideInsight,
  evaluateGuideExperiments,
  getActiveDismissalFilters,
  isInsightDismissed,
  readGuideFeedback,
  removeIgnoredStretch,
  resolveGuideExperiment,
  restoreGuideInsight,
  startGuideExperiment,
  type GuideFeedbackState,
} from "@/lib/guideFeedback";
import { computeRebalanceProposal, type RebalanceProposal } from "@/lib/rebalance";
import { resolveGoalHorizonDays, toLocalDateKey } from "@/lib/trajectory";
import { diffCalendarDays } from "@/lib/paceEngine";
import { getEffectiveEntitlements, getSubscriptionState } from "@/services/monetizationService";
import { loadSystemPreferences } from "@/lib/onboardingPreferences";
import { toast } from "@/hooks/use-toast";
import { soundEngine } from "@/hooks/useSoundEffects";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { cn } from "@/lib/utils";

const WEEKDAY_INDEX_BY_NAME: Record<string, number> = {
  Sunday: 0,
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
};

const PATTERN_LABELS: Record<string, string> = {
  "off-baseline-stretch": "Quiet stretch",
  "reserve-turnaround": "Holding steady",
  "binge-hangover": "Heavy days",
  "binge-cap": "Daily pacing",
  "launchpad-routine": "Anchor habit",
  "drag-routine": "List weight",
  "priority-avoidance": "Priority gap",
  "post-win-coasting": "After good runs",
  "focus-balance": "Focus balance",
  "focus-routine-gap": "Focus balance",
  "weekday-weekend-split": "Week vs. weekend",
  "midweek-crash": "Weekly energy",
  "late-night-hangover": "Late check-offs",
  "comeback-pattern": "Restart key",
  "broad-task-friction": "Task clarity",
  "silent-deferral-loop": "Postponed tasks",
  "all-green-no-goal": "Goal traction",
  momentum: "Momentum",
  "recurring-friction": "Repeating habits",
  "goal-alignment": "Goal steps",
  "early-baseline": "Getting started",
  "reentry-cadence": "Quiet stretch",
  "repeated-commitment": "Repeating task",
  "weekday-miss-pattern": "Day pattern",
  "series-reliability": "List weight",
  "routine-load-balance": "Routine load",
  "buffer-margin": "Extra days",
  "recovery-after-miss": "Recovery",
  "trajectory-position": "Pace check",
};

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.03,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: TIS_SPRINGS.settle,
  },
};

const MAX_SURFACED_INSIGHTS = 4;
const MAX_VISIBLE_SECONDARY = 2;

function formatShortRangeLabel(range: DateRange): string {
  const fmt = (key: string) => {
    const [y, m, d] = key.split("-").map(Number);
    if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return key;
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).toLocaleDateString("en-US", {
      timeZone: "UTC",
      month: "short",
      day: "numeric",
    });
  };
  const s = fmt(range.startDate);
  const e = fmt(range.endDate);
  return s === e ? s : `${s} – ${e}`;
}

function formatCategoryLabel(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return "";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}

function inferExperimentDays(experimentCopy?: string): number {
  if (!experimentCopy) return 7;
  if (/\b5 days?\b/i.test(experimentCopy)) return 5;
  if (/\b2 weeks?\b|\b2 weekends?\b|\b14 days?\b/i.test(experimentCopy)) return 14;
  return 7;
}

function hasPositiveAccent(item: GuideFeedItem): boolean {
  if (item.id === "reserve-turnaround") return true;
  if (item.id === "launchpad-routine") return true;
  if (item.id === "comeback-pattern") return true;
  if (item.id === "early-baseline") return true;
  if (item.id === "momentum" && (item.comparison?.delta ?? 0) >= 0) return true;
  if (item.id === "goal-alignment" && item.fingerprint === "goal-alignment:linked-stronger") {
    return true;
  }
  return false;
}

function computeExperimentBaselineRate(
  item: GuideFeedItem,
  bundle: GuideEvidenceBundle,
): number | null {
  const targetRole =
    item.id === "focus-balance" || item.id === "focus-routine-gap" ? "focus" : undefined;
  const scoped = bundle.resolvedOccurrences.filter((occ) => {
    if (item.targetSeriesId && occ.seriesId !== item.targetSeriesId) return false;
    if (targetRole && occ.role !== targetRole) return false;
    return true;
  });
  if (scoped.length === 0) return null;
  const done = scoped.filter((o) => o.outcome === "completed").length;
  return Number((done / scoped.length).toFixed(2));
}

interface ItemActionConfig {
  primaryLabel: string;
  primaryTo?: string;
  onPrimary?: () => void;
  primaryIcon?: "rebalance" | "pause" | "break" | "arrow";
}

export default function Mentor() {
  const { user, profile } = useAuth();
  const {
    state,
    loading,
    error,
    reload,
    updateSeriesRecurrence,
    pauseSeries,
    todayStr,
    serverNowMs,
    completions,
  } = useDashboardDataContext();

  const userId = user?.id;
  const [feedback, setFeedback] = useState<GuideFeedbackState>(() => readGuideFeedback(userId));
  const [rebalanceOpen, setRebalanceOpen] = useState(false);
  const [selectedProposal, setSelectedProposal] = useState<RebalanceProposal | null>(null);
  const [heroDetailsOpen, setHeroDetailsOpen] = useState(false);
  const [expandedSecondaryKeys, setExpandedSecondaryKeys] = useState<Set<string>>(() => new Set());
  const [showAllPatterns, setShowAllPatterns] = useState(false);
  const [showAdjustments, setShowAdjustments] = useState(false);
  const [pausingSeriesId, setPausingSeriesId] = useState<string | null>(null);
  const hasSettledRef = useRef(false);
  const shouldReduceMotion = useReducedMotion();

  if (!loading) {
    hasSettledRef.current = true;
  }

  useEffect(() => {
    setFeedback(readGuideFeedback(userId));
  }, [userId]);

  useEffect(() => {
    const syncFeedback = () => setFeedback(readGuideFeedback(userId));
    window.addEventListener(GUIDE_FEEDBACK_UPDATED_EVENT, syncFeedback);
    window.addEventListener("storage", syncFeedback);
    return () => {
      window.removeEventListener(GUIDE_FEEDBACK_UPDATED_EVENT, syncFeedback);
      window.removeEventListener("storage", syncFeedback);
    };
  }, [userId]);

  if (loading && !hasSettledRef.current) {
    return (
      <div className="max-w-[1120px] mx-auto w-full min-w-0 px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8">
        <PageHeader title="Checking your pace" />
        <div
          className="min-h-[54dvh] flex items-center justify-center"
          role="status"
          aria-busy="true"
          aria-label="Loading guide"
        >
          <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
          <span className="sr-only">Loading guide</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-[1120px] mx-auto w-full min-w-0 px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8">
        <PageHeader title="History unavailable" />
        <section
          className="milled-slab rounded-[20px] border border-border bg-card p-5 sm:p-6"
          aria-label="Guide unavailable"
        >
          <h2 className="text-[17px] font-semibold leading-[1.25] text-foreground">
            We couldn&apos;t load your history.
          </h2>
          <p className="mt-2 text-[14px] font-normal leading-[1.5] text-muted-foreground">
            This is usually temporary.
          </p>
          <Button
            size="lg"
            onClick={() => void reload()}
            className="mt-5 min-h-[44px] px-5 gap-2 rounded-[12px] bg-primary hover:bg-primary-hover text-primary-foreground text-[15px] font-semibold tracking-normal"
          >
            <RotateCcw className="size-4 shrink-0" aria-hidden="true" />
            <span>Try again</span>
          </Button>
        </section>
      </div>
    );
  }

  const safeQuests = Array.isArray(state?.quests) ? state.quests.filter(Boolean) : [];
  const safeCompletions = Array.isArray(completions) ? completions.filter(Boolean) : [];
  const systemPrefs = loadSystemPreferences();
  const tz = profile?.timezone || "UTC";
  const entitlements = getEffectiveEntitlements(getSubscriptionState());
  const activeHorizonDays = resolveGoalHorizonDays({
    preferredHorizonDays: systemPrefs?.horizonDays,
    entitlementHorizonDays: entitlements.horizonDays,
    hasProAccess: entitlements.hasProAccess,
  });

  const effectiveNowMs = serverNowMs ?? Date.now();
  const effectiveTodayStr = todayStr || toLocalDateKey(effectiveNowMs, tz);
  const goalStartDate =
    profile?.primary_goal_start_date ||
    systemPrefs?.goalStartDate ||
    (profile?.created_at ? toLocalDateKey(profile.created_at, tz) : effectiveTodayStr) ||
    null;

  const dismissalFilters = getActiveDismissalFilters(feedback, effectiveNowMs);

  const guideOptions: GuideContextOptions = {
    primaryGoal: profile?.primary_goal,
    startDate: goalStartDate,
    targetDate: profile?.primary_goal_target_date,
    timeWindow: systemPrefs?.timeWindow,
    horizonDays: activeHorizonDays,
    timezone: tz,
    todayStr: effectiveTodayStr,
    nowMs: effectiveNowMs,
    completions: safeCompletions,
    pausePeriods: profile?.goal_pauses ?? undefined,
    ignoredRanges: feedback.ignoredStretches,
    dismissedIds: dismissalFilters.dismissedIds,
    dismissedFingerprints: dismissalFilters.dismissedFingerprints,
  };

  const evidenceBundle = reconstructGuideEvidence(safeQuests, tz, guideOptions);
  const feed = deriveGuideFeed(safeQuests, tz, guideOptions);
  const pace = evidenceBundle.pace;
  const bufferTotalFallback =
    pace?.bufferDaysTotal ?? Math.max(1, Math.round(activeHorizonDays * 0.1));

  const rebalanceBaseOpts = {
    primaryGoal: guideOptions.primaryGoal,
    startDate: guideOptions.startDate,
    targetDate: guideOptions.targetDate,
    timeWindow: guideOptions.timeWindow,
    horizonDays: guideOptions.horizonDays,
    timezone: guideOptions.timezone,
    todayStr: guideOptions.todayStr,
    nowMs: guideOptions.nowMs,
    completions: guideOptions.completions,
    pausePeriods: guideOptions.pausePeriods,
    ignoredRanges: guideOptions.ignoredRanges,
  };

  const globalRebalanceProposal = computeRebalanceProposal(safeQuests, tz, rebalanceBaseOpts);

  const evaluatedExperiments = evaluateGuideExperiments(feedback, evidenceBundle);
  const activeExperiments = evaluatedExperiments.filter((e) => e.experiment.status === "active");
  const activeDismissed = feedback.dismissed.filter((d) =>
    isInsightDismissed(feedback, d.insightId, d.fingerprint, effectiveNowMs),
  );

  const toggleSecondaryKey = (key: string) => {
    setExpandedSecondaryKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const resolveMatchingProposal = (item: GuideFeedItem): RebalanceProposal | null => {
    if (item.id === "weekday-weekend-split") {
      const isWeekendDrop = item.fingerprint === "weekday-weekend-split:weekend-drop";
      const weakDays = isWeekendDrop ? [0, 6] : [1, 2, 3, 4, 5];
      if (item.targetSeriesId) {
        const targeted = computeRebalanceProposal(safeQuests, tz, {
          ...rebalanceBaseOpts,
          targetSeriesId: item.targetSeriesId,
          preferredFromDays: weakDays,
        });
        if (targeted) return targeted;
      }
      return computeRebalanceProposal(safeQuests, tz, {
        ...rebalanceBaseOpts,
        preferredFromDays: weakDays,
      });
    }

    if (item.id === "midweek-crash") {
      return computeRebalanceProposal(safeQuests, tz, {
        ...rebalanceBaseOpts,
        preferredFromDays: [4, 5, 6, 0],
      });
    }

    if (item.id === "weekday-miss-pattern") {
      const dayName = item.fingerprint?.split(":")[1];
      const expectedWeekday = dayName ? WEEKDAY_INDEX_BY_NAME[dayName] : undefined;
      if (expectedWeekday === undefined) return null;
      return computeRebalanceProposal(safeQuests, tz, {
        ...rebalanceBaseOpts,
        preferredFromDays: [expectedWeekday],
      });
    }

    if (item.targetSeriesId) {
      if (globalRebalanceProposal?.seriesId === item.targetSeriesId) {
        return globalRebalanceProposal;
      }
      return computeRebalanceProposal(safeQuests, tz, {
        ...rebalanceBaseOpts,
        targetSeriesId: item.targetSeriesId,
      });
    }

    return item.actionKind === "rebalance" ? globalRebalanceProposal : null;
  };

  const handleApplyProposal = async (seriesId: string, targetDays: number[]) => {
    const { error: err } = await updateSeriesRecurrence(seriesId, targetDays);
    if (err) {
      soundEngine.playError();
      toast({
        title: "Could not update routine days",
        description: "Please try again.",
        variant: "destructive",
      });
      throw err;
    }
    toast({
      title: "Schedule updated",
      description: "Routine days saved.",
    });
  };

  const handlePauseRoutine = async (
    seriesId: string,
    opts?: { fromModal?: boolean },
  ) => {
    setPausingSeriesId(seriesId);
    try {
      const { error: err } = await pauseSeries(seriesId);
      if (err) {
        soundEngine.playError();
        toast({
          title: "Could not pause routine",
          description: "Please try again.",
          variant: "destructive",
        });
        if (opts?.fromModal) throw err;
        return;
      }
      if (!opts?.fromModal) {
        soundEngine.playConfirmation();
      }
      toast({
        title: "Routine paused",
        description: "Turn it back on anytime in Tasks.",
      });
    } catch (err) {
      if (opts?.fromModal) throw err;
      soundEngine.playError();
      toast({
        title: "Could not pause routine",
        description: "Please try again.",
        variant: "destructive",
      });
    } finally {
      setPausingSeriesId(null);
    }
  };

  const handleMarkBreak = (range: DateRange) => {
    const label = formatShortRangeLabel(range);
    const next = addIgnoredStretch(
      userId,
      { startDate: range.startDate, endDate: range.endDate, label },
      new Date(effectiveNowMs).toISOString(),
    );
    setFeedback(next);
    soundEngine.playConfirmation();
    toast({
      title: "Break marked",
      description: `${label} excluded from patterns.`,
    });
  };

  const handleDismiss = (
    item: GuideFeedItem,
    reason: "not-a-pattern" | "already-know",
  ) => {
    const next = dismissGuideInsight(
      userId,
      { insightId: item.id, fingerprint: item.fingerprint, reason },
      new Date(effectiveNowMs).toISOString(),
    );
    setFeedback(next);
    setHeroDetailsOpen(false);
    toast({
      title: reason === "not-a-pattern" ? "Pattern hidden" : "Marked as known",
      description: "Restore anytime below.",
    });
  };

  const handleStartExperiment = (item: GuideFeedItem) => {
    const baselineRate = computeExperimentBaselineRate(item, evidenceBundle);
    const durationDays = inferExperimentDays(item.experiment || item.adjustment);
    const next = startGuideExperiment(
      userId,
      {
        insightId: item.id,
        title: formatCategoryLabel(item.categoryLabel),
        actionCopy: item.experiment || item.adjustment,
        targetSeriesId: item.targetSeriesId,
        startDate: effectiveTodayStr,
        durationDays,
        baselineRate,
      },
      new Date(effectiveNowMs).toISOString(),
    );
    setFeedback(next);
    soundEngine.playConfirmation();
    toast({
      title: `${durationDays}-day try started`,
      description: "Track progress right here this week.",
    });
  };

  const handleResolveExperiment = (experimentId: string, status: "kept" | "reverted") => {
    const next = resolveGuideExperiment(userId, experimentId, status);
    setFeedback(next);
    toast({
      title: status === "kept" ? "Habit kept" : "Try stopped",
    });
  };

  const handleRemoveStretch = (stretchId: string) => {
    setFeedback(removeIgnoredStretch(userId, stretchId));
  };

  const handleRestoreInsight = (insightId: string) => {
    setFeedback(restoreGuideInsight(userId, insightId));
  };

  const handleClearAllDismissed = () => {
    setFeedback(clearDismissedInsights(userId));
  };

  const resolveItemAction = (item: GuideFeedItem): ItemActionConfig => {
    const matchingProposal =
      item.actionKind === "rebalance" || item.actionKind === "pause-series"
        ? resolveMatchingProposal(item)
        : null;

    switch (item.actionKind) {
      case "mark-break":
        if (item.stretchRange) {
          return {
            primaryLabel: "Mark break",
            primaryIcon: "break",
            onPrimary: () => handleMarkBreak(item.stretchRange!),
          };
        }
        return {
          primaryLabel: "Open tasks",
          primaryIcon: "arrow",
          primaryTo: "/quests",
        };

      case "rebalance":
        if (matchingProposal) {
          if (entitlements.canUseAutoRebalance) {
            return {
              primaryLabel:
                matchingProposal.actionMode === "trim"
                  ? `Drop ${matchingProposal.fromDayLabel}`
                  : `Move ${matchingProposal.fromDayLabel} → ${matchingProposal.toDayLabel}`,
              primaryIcon: "rebalance",
              onPrimary: () => {
                setSelectedProposal(matchingProposal);
                setRebalanceOpen(true);
              },
            };
          }
          return {
            primaryLabel: "Unlock shifts (Pro)",
            primaryIcon: "arrow",
            primaryTo: "/subscription",
          };
        }
        return {
          primaryLabel:
            item.id === "series-reliability" || item.id === "recurring-friction"
              ? "Manage routines"
              : "Adjust schedule",
          primaryIcon: "arrow",
          primaryTo: "/quests",
        };

      case "pause-series":
        if (item.targetSeriesId) {
          const seriesId = item.targetSeriesId;
          return {
            primaryLabel: pausingSeriesId === seriesId ? "Pausing…" : "Pause routine",
            primaryIcon: "pause",
            onPrimary: () => {
              void handlePauseRoutine(seriesId);
            },
          };
        }
        return {
          primaryLabel: "Manage routines",
          primaryIcon: "arrow",
          primaryTo: "/quests",
        };

      case "focus-first":
        return {
          primaryLabel: "Open Focus",
          primaryIcon: "arrow",
          primaryTo: "/quests",
        };

      case "shrink-task":
        return {
          primaryLabel:
            item.id === "silent-deferral-loop" ? "Review later tasks" : "Edit in Tasks",
          primaryIcon: "arrow",
          primaryTo: item.id === "silent-deferral-loop" ? "/quests#rescheduled" : "/quests",
        };

      case "link-goal":
        return {
          primaryLabel: "Link routines",
          primaryIcon: "arrow",
          primaryTo: "/quests",
        };

      case "review-goal":
        return {
          primaryLabel: "Review goal steps",
          primaryIcon: "arrow",
          primaryTo: "/quests",
        };

      case "view-pace":
        return {
          primaryLabel: "View pace",
          primaryIcon: "arrow",
          primaryTo: "/journey",
        };

      case "open-tasks":
      default:
        return {
          primaryLabel:
            item.id === "repeated-commitment"
              ? "Make a routine"
              : "Open tasks",
          primaryIcon: "arrow",
          primaryTo: "/quests",
        };
    }
  };

  const hasAnyHistory = safeQuests.length > 0 || safeCompletions.length > 0;
  const hasAdjustments =
    feedback.ignoredStretches.length > 0 || activeDismissed.length > 0;

  if (!hasAnyHistory && !hasAdjustments && activeExperiments.length === 0) {
    return (
      <div className="max-w-[1120px] mx-auto w-full min-w-0 px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8 space-y-6">
        <PageHeader title="Start logging" />
        <section
          aria-label="No patterns yet"
          className="rounded-[20px] border border-border bg-card px-5 py-7 sm:p-8 flex flex-col items-start gap-4 max-w-lg"
        >
          <MessageSquare className="size-6 text-kinetic-ink" strokeWidth={1.75} aria-hidden="true" />
          <div className="space-y-1.5">
            <h2 className="text-[17px] font-semibold leading-[1.25] text-foreground">
              No patterns yet
            </h2>
            <p className="text-[14px] font-normal leading-[1.45] text-muted-foreground">
              Log a few days of tasks and Guide will map what works best for you.
            </p>
          </div>
          <Button
            asChild
            className="min-h-[44px] px-5 rounded-[12px] bg-primary hover:bg-primary-hover text-primary-foreground text-[15px] font-semibold tracking-normal"
          >
            <Link to="/quests">
              <span>Open tasks</span>
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </Link>
          </Button>
        </section>
      </div>
    );
  }

  const heroItem = feed.hero;
  const secondaryItems = feed.secondary.slice(0, MAX_SURFACED_INSIGHTS);
  const visibleSecondary = showAllPatterns
    ? secondaryItems
    : secondaryItems.slice(0, MAX_VISIBLE_SECONDARY);
  const totalSurfaced = (heroItem ? 1 : 0) + secondaryItems.length;

  const bufferDepleted = Boolean(pace && pace.bufferDaysRemaining === 0);
  const isOverallStrong = Boolean(
    feed.summary.rate !== null &&
      feed.summary.rate >= 80 &&
      !bufferDepleted &&
      (pace?.horizonExtensionDays ?? 0) === 0,
  );

  const pageHeading =
    totalSurfaced === 0
      ? isOverallStrong
        ? "On track"
        : "All steady"
      : totalSurfaced === 1 && heroItem?.id === "early-baseline"
        ? "First few days"
        : isOverallStrong
          ? `On track · ${totalSurfaced} ${totalSurfaced === 1 ? "note" : "notes"}`
          : `${totalSurfaced} ${totalSurfaced === 1 ? "note" : "notes"} for you`;

  const heroVisual = heroItem ? buildGuideVisualSpec(heroItem, evidenceBundle) : null;
  const heroAction = heroItem ? resolveItemAction(heroItem) : null;
  const heroProposal =
    heroItem &&
    heroAction?.onPrimary &&
    (heroItem.actionKind === "rebalance" || heroItem.actionKind === "pause-series")
      ? resolveMatchingProposal(heroItem)
      : null;
  const heroActionLine =
    heroProposal && entitlements.canUseAutoRebalance
      ? heroProposal.actionMode === "trim"
        ? `Drop ${heroProposal.fromDayLabel} from "${heroProposal.questTitle}"`
        : `Move ${heroProposal.fromDayLabel} to ${heroProposal.toDayLabel} for a lighter week`
      : heroVisual?.actionLine ?? "";
  const heroExperimentRunning = heroItem
    ? activeExperiments.some((e) => e.experiment.insightId === heroItem.id)
    : false;
  const heroExperimentDays = heroItem
    ? inferExperimentDays(heroItem.experiment || heroItem.adjustment)
    : 7;
  const canOfferHeroExperiment = Boolean(
    heroItem?.experiment &&
      !heroExperimentRunning &&
      heroAction &&
      !heroAction.onPrimary,
  );

  const paceLabel = pace
    ? pace.paceStatus === "complete"
      ? "Done"
      : pace.paceStatus === "critical" || pace.isHorizonExpired
        ? "Passed"
        : pace.horizonExtensionDays > 0
          ? `+${pace.horizonExtensionDays}d`
          : pace.isEarlyArrival
            ? "Ahead"
            : "On pace"
    : "Active";

  const isPaceMono = Boolean(
    pace &&
      pace.paceStatus !== "complete" &&
      pace.paceStatus !== "critical" &&
      !pace.isHorizonExpired &&
      pace.horizonExtensionDays > 0,
  );

  const activeModalProposal = selectedProposal ?? globalRebalanceProposal;

  return (
    <motion.div
      variants={shouldReduceMotion ? undefined : containerVariants}
      initial={shouldReduceMotion ? false : "hidden"}
      animate="visible"
      className="max-w-[1120px] mx-auto w-full min-w-0 overflow-x-clip isolate px-5 sm:px-6 lg:px-8 pt-4 pb-[calc(env(safe-area-inset-bottom,0px)+7.5rem)] sm:pt-8 md:pb-16 space-y-6"
    >
      <PageHeader title={pageHeading} />

      {/* ── 1. GLANCEABLE TELEMETRY STRIP ── */}
      <motion.div
        variants={shouldReduceMotion ? undefined : itemVariants}
        className="grid grid-cols-3 divide-x divide-border/50 border-y border-border/50 py-3 min-w-0 -mt-3"
      >
        <div className="pr-3 sm:pr-5 min-w-0">
          <span className="text-[12px] font-medium text-muted-foreground block leading-[1.35]">
            Done
          </span>
          <span
            className={cn(
              "text-[20px] sm:text-2xl font-semibold tabular-nums text-foreground mt-0.5 block leading-[1.15]",
              feed.summary.rate !== null ? "font-mono" : "font-sans",
            )}
          >
            {feed.summary.rate !== null ? `${feed.summary.rate}%` : "Day 1"}
          </span>
          <span className="text-[12px] font-normal text-muted-foreground mt-0.5 block leading-[1.35] break-words font-mono tabular-nums">
            {feed.summary.total > 0
              ? `${feed.summary.completed}/${feed.summary.total}`
              : "Starting"}
          </span>
        </div>

        <div className="px-3 sm:px-5 min-w-0">
          <span className="text-[12px] font-medium text-muted-foreground block leading-[1.35]">
            Extra days
          </span>
          <span
            className={cn(
              "text-[20px] sm:text-2xl font-semibold font-mono tabular-nums mt-0.5 block leading-[1.15]",
              bufferDepleted ? "text-destructive" : "text-kinetic-ink",
            )}
          >
            {pace
              ? `${pace.bufferDaysRemaining}/${pace.bufferDaysTotal}`
              : `${bufferTotalFallback}/${bufferTotalFallback}`}
          </span>
          <span className="text-[12px] font-normal text-muted-foreground mt-0.5 block leading-[1.35] break-words">
            left
          </span>
        </div>

        <div className="pl-3 sm:pl-5 min-w-0">
          <span className="text-[12px] font-medium text-muted-foreground block leading-[1.35]">
            Finish
          </span>
          <span
            className={cn(
              "text-[20px] sm:text-2xl font-semibold tabular-nums text-foreground mt-0.5 block leading-[1.15] break-words",
              isPaceMono ? "font-mono" : "font-sans",
            )}
          >
            {paceLabel}
          </span>
          <span className="text-[12px] font-normal text-muted-foreground mt-0.5 block leading-[1.35] break-words">
            {pace ? pace.projectedFinishDateFormatted : `${activeHorizonDays}d goal`}
          </span>
        </div>
      </motion.div>

      {/* ── 2. VISUAL HERO PATTERN ── */}
      {heroItem && heroAction && heroVisual ? (
        <motion.section
          variants={shouldReduceMotion ? undefined : itemVariants}
          aria-labelledby="primary-insight-heading"
          className="isolate rounded-[20px] border border-border bg-card p-5 sm:p-6 space-y-4 min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <span
              className={cn(
                "text-[12px] font-semibold px-2.5 py-0.5 rounded-[10px]",
                hasPositiveAccent(heroItem)
                  ? "bg-primary/10 text-kinetic-ink"
                  : "bg-muted text-foreground",
              )}
            >
              {formatCategoryLabel(heroItem.categoryLabel)}
            </span>

            {heroItem.evidenceTier === "early_clue" && (
              <span className="text-[12px] font-medium text-muted-foreground">
                Early clue
              </span>
            )}
          </div>

          <h2
            id="primary-insight-heading"
            className="text-[18px] sm:text-[20px] font-semibold text-foreground leading-[1.2] break-words"
          >
            {heroVisual.headline}
          </h2>

          {/* Visual Proof Diagram (replaces multi-sentence reading wall) */}
          <InsightVisual diagram={heroVisual.diagram} />

          {/* Crisp 1-line action + CTA */}
          <div className="pt-3 border-t border-border/50 space-y-3 min-w-0">
            <p className="text-[14px] font-normal text-foreground/90 leading-[1.4] break-words">
              {heroActionLine}
            </p>

            {heroExperimentRunning && (
              <p className="text-[13px] font-medium text-kinetic-ink">
                {heroExperimentDays}-day try active below
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {heroAction.onPrimary ? (
                <Button
                  type="button"
                  size="sm"
                  loading={
                    heroItem.actionKind === "pause-series" &&
                    Boolean(heroItem.targetSeriesId) &&
                    pausingSeriesId === heroItem.targetSeriesId
                  }
                  disabled={
                    heroItem.actionKind === "pause-series" &&
                    pausingSeriesId !== null
                  }
                  onClick={() => {
                    heroAction.onPrimary?.();
                  }}
                  className="min-h-[44px] px-5 text-[14px] font-semibold tracking-normal gap-2 rounded-[12px] bg-primary hover:bg-primary-hover text-primary-foreground"
                >
                  {heroAction.primaryIcon === "rebalance" && (
                    <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
                  )}
                  {heroAction.primaryIcon === "pause" &&
                    pausingSeriesId !== heroItem.targetSeriesId && (
                      <Pause className="size-3.5 shrink-0" aria-hidden="true" />
                    )}
                  {heroAction.primaryIcon === "break" && (
                    <CalendarOff className="size-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{heroAction.primaryLabel}</span>
                  {heroAction.primaryIcon === "arrow" && (
                    <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
                  )}
                </Button>
              ) : (
                <Button
                  asChild
                  size="sm"
                  className="min-h-[44px] px-5 text-[14px] font-semibold tracking-normal gap-2 rounded-[12px] bg-primary hover:bg-primary-hover text-primary-foreground"
                >
                  <Link to={heroAction.primaryTo || "/quests"}>
                    <span>{heroAction.primaryLabel}</span>
                    <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
                  </Link>
                </Button>
              )}

              {canOfferHeroExperiment && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleStartExperiment(heroItem)}
                  className="min-h-[44px] px-4 text-[13px] font-medium tracking-normal gap-1.5 rounded-[12px]"
                >
                  <Play className="size-3.5 shrink-0 text-kinetic-ink" aria-hidden="true" />
                  <span>Try {heroExperimentDays}d</span>
                </Button>
              )}
            </div>
          </div>

          {/* Progressive Disclosure: Why? + Room-for-error caveat + 1 quiet Hide action */}
          <div className="pt-1 min-w-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setHeroDetailsOpen((prev) => !prev)}
              aria-expanded={heroDetailsOpen}
              className="w-full min-h-[44px] h-auto py-2.5 px-3.5 rounded-[12px] border-border/80 bg-muted/35 hover:bg-muted/60 justify-between gap-2 text-[12px] font-normal tracking-normal text-muted-foreground hover:text-foreground"
            >
              <span className="text-left break-words min-w-0 flex-1 whitespace-normal leading-[1.35]">
                <span className="font-medium text-foreground/90">Why?</span>
                {" · "}
                {heroVisual.uncertaintyHint}
              </span>
              <ChevronDown
                className={cn(
                  "size-4 shrink-0 transition-transform duration-200",
                  heroDetailsOpen && "rotate-180",
                )}
                aria-hidden="true"
              />
            </Button>

            {heroDetailsOpen && (
              <div className="pt-3 pb-1 px-1 space-y-2.5 min-w-0">
                <p className="text-[13px] font-normal text-foreground/85 leading-[1.45] break-words">
                  {heroItem.evidence || heroItem.observation}
                </p>
                <p className="text-[12px] font-normal text-muted-foreground leading-[1.45] break-words">
                  {heroItem.caveat}
                </p>
                <div className="pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleDismiss(heroItem, "not-a-pattern")}
                    className="min-h-[44px] px-3.5 rounded-[12px] text-[13px] font-medium tracking-normal gap-1.5 text-muted-foreground hover:text-foreground"
                  >
                    <EyeOff className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Hide</span>
                  </Button>
                </div>
              </div>
            )}
          </div>
        </motion.section>
      ) : (
        <motion.section
          variants={shouldReduceMotion ? undefined : itemVariants}
          aria-label="No patterns right now"
          className="rounded-[20px] border border-border bg-card p-5 sm:p-6 space-y-3"
        >
          <h2 className="text-[17px] font-semibold leading-[1.25] text-foreground">
            Nothing flagged right now
          </h2>
          <p className="text-[14px] font-normal leading-[1.45] text-muted-foreground">
            Keep logging normally — Guide speaks up only when a real pattern shows up.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button
              asChild
              className="min-h-[44px] px-5 rounded-[12px] bg-primary hover:bg-primary-hover text-primary-foreground text-[14px] font-semibold tracking-normal"
            >
              <Link to="/quests">
                <span>Open tasks</span>
                <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
              </Link>
            </Button>
            {activeDismissed.length > 0 && (
              <Button
                type="button"
                variant="outline"
                onClick={handleClearAllDismissed}
                className="min-h-[44px] px-4 rounded-[12px] text-[13px] font-medium tracking-normal"
              >
                Show hidden patterns
              </Button>
            )}
          </div>
        </motion.section>
      )}

      {/* ── 3. ACTIVE TRIES (VISUAL DAY PILLS) ── */}
      {activeExperiments.length > 0 && (
        <motion.section
          variants={shouldReduceMotion ? undefined : itemVariants}
          aria-label="Active tries"
          className="space-y-2.5 min-w-0"
        >
          <div className="px-1 flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-foreground leading-[1.35]">
              Active tries
            </h2>
            <span className="text-[12px] font-mono text-muted-foreground tabular-nums">
              {activeExperiments.length}
            </span>
          </div>

          <div className="divide-y divide-border/50 border-t border-b border-border/50">
            {activeExperiments.map((ev) => {
              const exp = ev.experiment;
              const totalDays = Math.max(
                3,
                Math.min(14, diffCalendarDays(exp.startDate, exp.endDate) || 7),
              );
              const elapsedInTry = Math.max(
                1,
                Math.min(totalDays, diffCalendarDays(exp.startDate, effectiveTodayStr) + 1),
              );
              const deltaText =
                ev.delta !== null
                  ? `${ev.delta >= 0 ? "+" : ""}${Math.round(ev.delta * 100)}%`
                  : null;
              const rateText =
                ev.currentRate !== null
                  ? `${ev.completed}/${ev.total}`
                  : "Day 1";

              return (
                <div
                  key={exp.id}
                  className="py-3.5 px-1 space-y-2.5 min-w-0"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                      <span className="text-[14px] font-semibold text-foreground break-words">
                        {exp.title}
                      </span>
                      <span className="text-[12px] font-mono text-muted-foreground tabular-nums shrink-0">
                        {ev.isComplete ? `${totalDays}d done` : `Day ${elapsedInTry}/${totalDays}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums text-[12px]">
                      <span className="text-muted-foreground">{rateText}</span>
                      {deltaText && (
                        <span
                          className={cn(
                            "font-semibold",
                            (ev.delta ?? 0) >= 0 ? "text-kinetic-ink" : "text-destructive",
                          )}
                        >
                          {deltaText}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Segmented day progress bar */}
                  <div
                    className="grid gap-1"
                    style={{ gridTemplateColumns: `repeat(${totalDays}, minmax(0, 1fr))` }}
                  >
                    {Array.from({ length: totalDays }).map((_, idx) => (
                      <div
                        key={idx}
                        className={cn(
                          "h-1.5 rounded-full",
                          idx < elapsedInTry ? "bg-primary" : "bg-muted",
                        )}
                      />
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
                    <p className="text-[12px] font-normal text-muted-foreground leading-[1.4] break-words flex-1 min-w-0">
                      {exp.actionCopy}
                    </p>
                    <div className="flex items-center justify-end gap-2 shrink-0">
                      {ev.isComplete ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleResolveExperiment(exp.id, "reverted")}
                            className="min-h-[44px] px-3.5 rounded-[12px] text-[13px] font-medium tracking-normal gap-1.5 text-muted-foreground hover:text-foreground"
                          >
                            <X className="size-3.5 shrink-0" aria-hidden="true" />
                            <span>Drop</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="default"
                            onClick={() => handleResolveExperiment(exp.id, "kept")}
                            className="min-h-[44px] px-4 rounded-[12px] text-[13px] font-semibold tracking-normal gap-1.5"
                          >
                            <Check className="size-3.5 shrink-0" aria-hidden="true" />
                            <span>Keep habit</span>
                          </Button>
                        </>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleResolveExperiment(exp.id, "reverted")}
                          className="min-h-[44px] px-3.5 rounded-[12px] text-[13px] font-medium tracking-normal gap-1.5 text-muted-foreground hover:text-foreground"
                        >
                          <X className="size-3.5 shrink-0" aria-hidden="true" />
                          <span>Stop</span>
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.section>
      )}

      {/* ── 4. OTHER PATTERNS (SINGLE-GLANCE ROWS, EXPAND ON TAP) ── */}
      {secondaryItems.length > 0 && (
        <motion.section
          variants={shouldReduceMotion ? undefined : itemVariants}
          aria-label="More observed patterns"
          className="space-y-2.5 min-w-0"
        >
          <div className="px-1 flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-foreground leading-[1.35]">
              More notes
            </h2>
            <span className="text-[12px] font-mono text-muted-foreground tabular-nums">
              {secondaryItems.length}
            </span>
          </div>

          <div className="space-y-2.5">
            <AnimatePresence initial={false}>
              {visibleSecondary.map((item) => {
                const spec = buildGuideVisualSpec(item, evidenceBundle);
                const action = resolveItemAction(item);
                const matchingProp =
                  action.onPrimary &&
                  (item.actionKind === "rebalance" || item.actionKind === "pause-series")
                    ? resolveMatchingProposal(item)
                    : null;
                const itemActionLine =
                  matchingProp && entitlements.canUseAutoRebalance
                    ? matchingProp.actionMode === "trim"
                      ? `Drop ${matchingProp.fromDayLabel} from "${matchingProp.questTitle}"`
                      : `Move ${matchingProp.fromDayLabel} to ${matchingProp.toDayLabel} for a lighter week`
                    : spec.actionLine;
                const isExpanded = expandedSecondaryKeys.has(item.key);

                return (
                  <motion.div
                    key={item.key}
                    initial={shouldReduceMotion ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={shouldReduceMotion ? undefined : { opacity: 0 }}
                    className="isolate min-w-0 rounded-[16px] border border-border bg-card"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSecondaryKey(item.key)}
                      aria-expanded={isExpanded}
                      className="w-full min-h-[60px] py-3 px-4 flex items-center justify-between gap-3 rounded-[16px] text-left hover:bg-muted/40 active:scale-[0.995] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <span
                          className={cn(
                            "text-[12px] font-medium block leading-[1.3] break-words",
                            hasPositiveAccent(item)
                              ? "text-kinetic-ink"
                              : "text-muted-foreground",
                          )}
                        >
                          {formatCategoryLabel(item.categoryLabel)}
                          {item.evidenceTier === "early_clue" ? " · Early" : ""}
                        </span>
                        <span className="text-[14px] font-semibold text-foreground leading-[1.35] block break-words">
                          {spec.headline}
                        </span>
                        <span className="inline-flex px-2 py-0.5 rounded-[8px] bg-muted text-foreground/85 font-mono tabular-nums text-[12px] font-medium break-words">
                          {spec.metricBadge}
                        </span>
                      </div>

                      <span className="size-8 rounded-[10px] border border-border/70 bg-muted/40 flex items-center justify-center shrink-0">
                        <ChevronDown
                          className={cn(
                            "size-4 text-muted-foreground transition-transform duration-200",
                            isExpanded && "rotate-180",
                          )}
                          aria-hidden="true"
                        />
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="px-4 pb-4 pt-3 border-t border-border/60 space-y-3 min-w-0">
                        <InsightVisual diagram={spec.diagram} compact />

                        <div className="space-y-1 min-w-0">
                          <p className="text-[13px] font-normal text-foreground/90 leading-[1.4] break-words">
                            {itemActionLine}
                          </p>
                          <p className="text-[12px] font-normal text-muted-foreground leading-[1.45] break-words">
                            {item.caveat}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {action.onPrimary ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="default"
                              loading={
                                item.actionKind === "pause-series" &&
                                Boolean(item.targetSeriesId) &&
                                pausingSeriesId === item.targetSeriesId
                              }
                              disabled={
                                item.actionKind === "pause-series" &&
                                pausingSeriesId !== null
                              }
                              onClick={() => action.onPrimary?.()}
                              className="min-h-[44px] h-auto py-2 px-4 text-[13px] gap-1.5 rounded-[12px] font-semibold tracking-normal text-center whitespace-normal"
                            >
                              {action.primaryIcon === "rebalance" && (
                                <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
                              )}
                              {action.primaryIcon === "pause" &&
                                pausingSeriesId !== item.targetSeriesId && (
                                  <Pause className="size-3.5 shrink-0" aria-hidden="true" />
                                )}
                              {action.primaryIcon === "break" && (
                                <CalendarOff className="size-3.5 shrink-0" aria-hidden="true" />
                              )}
                              <span>{action.primaryLabel}</span>
                              {action.primaryIcon === "arrow" && (
                                <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
                              )}
                            </Button>
                          ) : (
                            <Button
                              asChild
                              size="sm"
                              variant="default"
                              className="min-h-[44px] h-auto py-2 px-4 text-[13px] gap-1.5 rounded-[12px] font-semibold tracking-normal text-center whitespace-normal"
                            >
                              <Link to={action.primaryTo || "/quests"}>
                                <span>{action.primaryLabel}</span>
                                <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
                              </Link>
                            </Button>
                          )}

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleDismiss(item, "not-a-pattern")}
                            className="min-h-[44px] h-auto py-2 px-3.5 rounded-[12px] text-[13px] font-medium tracking-normal gap-1.5 text-muted-foreground hover:text-foreground whitespace-normal"
                          >
                            <EyeOff className="size-3.5 shrink-0" aria-hidden="true" />
                            <span>Hide</span>
                          </Button>
                        </div>
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>

          {secondaryItems.length > MAX_VISIBLE_SECONDARY && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowAllPatterns((prev) => !prev)}
              className="w-full min-h-[44px] h-auto py-2 rounded-[12px] text-[13px] font-medium tracking-normal flex items-center justify-center gap-1.5 whitespace-normal"
              aria-expanded={showAllPatterns}
            >
              <span>
                {showAllPatterns
                  ? "Show fewer"
                  : `Show ${secondaryItems.length - MAX_VISIBLE_SECONDARY} more`}
              </span>
              <ChevronDown
                className={cn(
                  "size-3.5 transition-transform duration-200",
                  showAllPatterns && "rotate-180",
                )}
                aria-hidden="true"
              />
            </Button>
          )}
        </motion.section>
      )}

      {/* ── 5. MARKED BREAKS & HIDDEN PATTERNS ── */}
      {hasAdjustments && (
        <motion.section
          variants={shouldReduceMotion ? undefined : itemVariants}
          aria-label="Marked breaks and hidden patterns"
          className="space-y-2.5 pt-1 min-w-0"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowAdjustments((prev) => !prev)}
            aria-expanded={showAdjustments}
            className="w-full min-h-[44px] px-3.5 rounded-[12px] justify-between text-[13px] font-medium tracking-normal text-muted-foreground hover:text-foreground"
          >
            <span>
              Breaks &amp; hidden ({feedback.ignoredStretches.length + activeDismissed.length})
            </span>
            <ChevronDown
              className={cn(
                "size-4 transition-transform duration-200",
                showAdjustments && "rotate-180",
              )}
              aria-hidden="true"
            />
          </Button>

          {showAdjustments && (
            <div className="border-t border-border/50 pt-3 space-y-4 min-w-0">
              {feedback.ignoredStretches.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-[13px] font-semibold text-foreground px-1">
                    Breaks excluded
                  </h3>
                  <ul className="divide-y divide-border/50 border-t border-b border-border/50">
                    {feedback.ignoredStretches.map((stretch) => (
                      <li
                        key={stretch.id}
                        className="py-2.5 px-1 flex items-center justify-between gap-3 min-w-0"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-medium text-foreground break-words">
                            {stretch.label}
                          </p>
                          <p className="text-[12px] font-mono text-muted-foreground break-words">
                            {stretch.startDate} – {stretch.endDate}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleRemoveStretch(stretch.id)}
                          className="min-h-[44px] px-3.5 rounded-[12px] text-[13px] font-medium tracking-normal shrink-0"
                        >
                          Remove
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {activeDismissed.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <h3 className="text-[13px] font-semibold text-foreground">
                      Hidden patterns
                    </h3>
                    {activeDismissed.length > 1 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleClearAllDismissed}
                        className="min-h-[44px] px-3.5 rounded-[12px] text-[13px] font-medium tracking-normal gap-1.5 text-kinetic-ink"
                      >
                        <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>Show all</span>
                      </Button>
                    )}
                  </div>
                  <ul className="divide-y divide-border/50 border-t border-b border-border/50">
                    {activeDismissed.map((record) => (
                      <li
                        key={record.insightId}
                        className="py-2.5 px-1 flex items-center justify-between gap-3 min-w-0"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-medium text-foreground break-words">
                            {PATTERN_LABELS[record.insightId] || "Observed pattern"}
                          </p>
                          <p className="text-[12px] font-normal text-muted-foreground break-words">
                            {record.reason === "already-know"
                              ? "Hidden 14d · known"
                              : "Hidden 45d · dismissed"}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleRestoreInsight(record.insightId)}
                          className="min-h-[44px] px-3.5 rounded-[12px] text-[13px] font-medium tracking-normal shrink-0"
                        >
                          Show
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </motion.section>
      )}

      {activeModalProposal && entitlements.canUseAutoRebalance && (
        <AutoRebalanceModal
          open={rebalanceOpen}
          onOpenChange={(nextOpen) => {
            setRebalanceOpen(nextOpen);
            if (!nextOpen) setSelectedProposal(null);
          }}
          proposal={activeModalProposal}
          onApplyProposal={handleApplyProposal}
          onPauseRoutine={(seriesId) => handlePauseRoutine(seriesId, { fromModal: true })}
        />
      )}
    </motion.div>
  );
}

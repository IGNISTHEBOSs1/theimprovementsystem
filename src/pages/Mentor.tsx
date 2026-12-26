import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MessageSquare, RotateCcw, ArrowRight, Pause, ChevronDown } from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { cn } from "@/lib/utils";
import { PlaceholderExperience } from "@/components/shared/PlaceholderExperience";
import { AutoRebalanceModal } from "@/components/mentor/AutoRebalanceModal";
import { useAuth } from "@/hooks/useAuth";
import { useDashboardDataContext } from "@/providers/DashboardDataProvider";
import { deriveGuidance } from "@/lib/guidance";
import { deriveInsights } from "@/lib/insights";
import {
  deriveFollowThroughStats,
  deriveGoalPace,
  resolveGoalHorizonDays,
  toLocalDateKey,
} from "@/lib/trajectory";
import { deriveGoalCompletionEvents } from "@/lib/completionsSync";
import { getEffectiveEntitlements, getSubscriptionState } from "@/services/monetizationService";
import { computeRebalanceProposal } from "@/lib/rebalance";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { loadSystemPreferences } from "@/lib/onboardingPreferences";
import { toast } from "@/hooks/use-toast";
import { soundEngine } from "@/hooks/useSoundEffects";

const GUIDANCE_CATEGORY_LABELS: Record<string, string> = {
  "early-baseline": "Getting Started",
  "reentry-cadence": "Back on Track",
  "focus-routine-gap": "Focus vs. Routines",
  "routine-load-balance": "Routine Load",
  "buffer-margin": "Extra Days",
  "peak-execution-day": "Best Day",
  "repeated-commitment": "Repeating Task",
  "weekday-miss-pattern": "Day Pattern",
  "series-reliability": "Tough Routine",
  "goal-linkage-gap": "Goal Steps",
  "recovery-after-miss": "Recovery",
  "trajectory-position": "Pace Check",
  "priority-completion-pattern": "Priority Balance",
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

interface RankedItem {
  key: string;
  categoryLabel: string;
  observation: string;
  evidence?: string;
  adjustment: string;
  actionLabel: string;
  actionDestination?: string;
  onAction?: () => void;
  strength: number;
  badgeText?: string;
  accent?: "emerald" | "neutral";
  comparison?: {
    recentRate: number;
    previousRate: number;
    delta: number;
  };
}

const MAX_SURFACED_INSIGHTS = 5;

export default function Mentor() {
  const navigate = useNavigate();
  const { profile } = useAuth();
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

  const [rebalanceOpen, setRebalanceOpen] = useState(false);
  const [showAllPatterns, setShowAllPatterns] = useState(false);
  const [pausingSeriesId, setPausingSeriesId] = useState<string | null>(null);
  const shouldReduceMotion = useReducedMotion();

  if (loading) {
    return (
      <div className="max-w-[1120px] mx-auto w-full min-w-0 px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8 space-y-6">
        <div className="h-20 animate-pulse rounded-[20px] bg-muted" aria-label="Loading your mentor" />
        <div className="h-44 animate-pulse rounded-[20px] bg-muted" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-[1120px] mx-auto w-full min-w-0 px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8">
        <section className="milled-slab rounded-[20px] border border-border bg-card p-6" aria-label="Mentor unavailable">
          <p className="text-[13px] font-medium text-muted-foreground">Mentor</p>
          <h2 className="mt-2 text-lg font-semibold text-foreground">We couldn&apos;t load your history.</h2>
          <p className="mt-2 text-sm text-muted-foreground">This is usually temporary. You can try again now.</p>
          <Button
            size="lg"
            onClick={() => void reload()}
            className="mt-4 min-h-[44px] px-5 rounded-[12px] bg-primary hover:bg-primary-hover text-primary-foreground font-medium tracking-tight transition-colors duration-150 active:scale-[0.98]"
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
  const completionEvents = deriveGoalCompletionEvents(safeQuests, completions, profile?.primary_goal);

  const guidance = deriveGuidance(safeQuests, tz, {
    primaryGoal: profile?.primary_goal,
    startDate: goalStartDate,
    targetDate: profile?.primary_goal_target_date,
    timeWindow: systemPrefs?.timeWindow,
    horizonDays: activeHorizonDays,
    nowMs: serverNowMs ?? undefined,
  });
  const insights = deriveInsights(safeQuests);
  const followThrough = deriveFollowThroughStats(safeQuests);
  const pace = deriveGoalPace(
    safeQuests,
    profile?.primary_goal_target_date,
    serverNowMs ?? undefined,
    profile?.primary_goal,
    {
      horizonDays: activeHorizonDays,
      timezone: tz,
      startDate: goalStartDate,
      pausePeriods: profile?.goal_pauses ?? undefined,
      completionEvents,
    }
  );
  const bufferTotalFallback = pace?.bufferDaysTotal ?? Math.max(1, Math.round(activeHorizonDays * 0.1));

  const recurring = insights.find((i) => i.id === "recurring-friction");
  const momentum = insights.find((i) => i.id === "momentum");
  const recovery = guidance.find((g) => g.id === "recovery-after-miss");
  const rebalanceProposal = computeRebalanceProposal(safeQuests, profile?.timezone || "UTC");

  const currentHour = new Date().getHours();
  const isEvening = currentHour >= 18 || currentHour < 4;

  const getGuidanceAction = (
    gId: string
  ): {
    actionLabel: string;
    actionDestination?: string;
    onAction?: () => void;
    accent?: "emerald" | "neutral";
  } => {
    switch (gId) {
      case "early-baseline":
        return { actionLabel: "Open Today's Tasks", actionDestination: "/quests", accent: "emerald" };
      case "reentry-cadence":
        return { actionLabel: "Pick One Task", actionDestination: "/quests", accent: "neutral" };
      case "focus-routine-gap":
        return { actionLabel: "Open Primary Focus", actionDestination: "/quests", accent: "neutral" };
      case "routine-load-balance":
        return { actionLabel: "Manage Routines", actionDestination: "/quests", accent: "neutral" };
      case "buffer-margin":
        return { actionLabel: "View Pace", actionDestination: "/journey", accent: "emerald" };
      case "peak-execution-day":
        return { actionLabel: "Adjust Schedule", actionDestination: "/quests", accent: "emerald" };
      case "repeated-commitment":
        return { actionLabel: "Make Routine", actionDestination: "/quests", accent: "neutral" };
      case "weekday-miss-pattern":
        return {
          actionLabel: rebalanceProposal
            ? rebalanceProposal.actionMode === "trim"
              ? `Drop ${rebalanceProposal.fromDayLabel}`
              : `Move ${rebalanceProposal.fromDayLabel} → ${rebalanceProposal.toDayLabel}`
            : "Adjust Schedule",
          onAction: rebalanceProposal ? () => setRebalanceOpen(true) : undefined,
          actionDestination: rebalanceProposal ? undefined : "/quests",
          accent: "neutral",
        };
      case "series-reliability":
        return {
          actionLabel: rebalanceProposal ? "Adjust Schedule" : "Manage Routines",
          onAction: rebalanceProposal ? () => setRebalanceOpen(true) : undefined,
          actionDestination: rebalanceProposal ? undefined : "/quests",
          accent: "neutral",
        };
      case "goal-linkage-gap":
        return { actionLabel: "Review Goal", actionDestination: "/profile", accent: "neutral" };
      case "recovery-after-miss":
        return { actionLabel: "Commit to Focus", actionDestination: "/quests", accent: "neutral" };
      case "trajectory-position":
        return { actionLabel: "View Pace", actionDestination: "/journey", accent: "neutral" };
      case "priority-completion-pattern":
      default:
        return { actionLabel: "Open Tasks", actionDestination: "/quests", accent: "neutral" };
    }
  };

  const getInsightMeta = (
    i: typeof insights[0]
  ): {
    actionLabel: string;
    actionDestination?: string;
    onAction?: () => void;
    accent?: "emerald" | "neutral";
    badgeText?: string;
  } => {
    switch (i.category) {
      case "recurring-friction":
        return {
          actionLabel: rebalanceProposal
            ? rebalanceProposal.actionMode === "trim"
              ? `Drop ${rebalanceProposal.fromDayLabel}`
              : `Move ${rebalanceProposal.fromDayLabel} → ${rebalanceProposal.toDayLabel}`
            : "Manage Routines",
          onAction: rebalanceProposal ? () => setRebalanceOpen(true) : undefined,
          actionDestination: rebalanceProposal ? undefined : "/quests",
          accent: "neutral",
          badgeText: i.ratio ? `${i.ratio.value} of ${i.ratio.total} misses` : undefined,
        };
      case "focus-balance":
        return { actionLabel: "Open Primary Focus", actionDestination: "/quests", accent: "neutral" };
      case "cadence-stability":
        return {
          actionLabel: "View Pace",
          actionDestination: "/journey",
          accent: "emerald",
          badgeText: i.ratio ? `${Math.round((i.ratio.value / i.ratio.total) * 100)}% steady` : undefined,
        };
      case "momentum":
        return {
          actionLabel: "View Pace",
          actionDestination: "/journey",
          accent: i.comparison && i.comparison.delta >= 0 ? "emerald" : "neutral",
          badgeText: i.comparison
            ? `${i.comparison.delta >= 0 ? "+" : ""}${Math.round(i.comparison.delta * 100)}% shift`
            : undefined,
        };
      case "goal-alignment":
        return { actionLabel: "Review Goal", actionDestination: "/profile", accent: "neutral" };
      case "follow-through":
      default:
        return { actionLabel: "Open Tasks", actionDestination: "/quests", accent: "emerald" };
    }
  };

  const allItems: RankedItem[] = [
    ...guidance.map((g): RankedItem => {
      const action = getGuidanceAction(g.id);
      return {
        key: `guidance-${g.id}`,
        categoryLabel: GUIDANCE_CATEGORY_LABELS[g.id] ?? "Pattern",
        observation: g.text,
        adjustment: g.nextStep || "Review today's tasks to stay consistent.",
        actionLabel: action.actionLabel,
        actionDestination: action.actionDestination,
        onAction: action.onAction,
        strength: g.strength,
        accent: action.accent,
      };
    }),
    ...insights.map((i): RankedItem => {
      const meta = getInsightMeta(i);
      return {
        key: `insight-${i.id}`,
        categoryLabel: i.categoryLabel,
        observation: i.observation,
        // Omit prose evidence on momentum since the visual bars already show it cleanly without repeating percentages
        evidence: i.category === "momentum" ? undefined : i.evidence,
        adjustment: i.adjustment || "Keep up your steady daily rhythm.",
        actionLabel: meta.actionLabel,
        actionDestination: meta.actionDestination,
        onAction: meta.onAction,
        strength: i.strength,
        badgeText: meta.badgeText,
        accent: meta.accent,
        comparison: i.comparison,
      };
    }),
  ].sort((a, b) => b.strength - a.strength);

  // Select ONE high-signal Hero item
  const heroKey = recurring
    ? "insight-recurring-friction"
    : isEvening && recovery
      ? "guidance-recovery-after-miss"
      : momentum
        ? "insight-momentum"
        : allItems[0]?.key ?? null;

  const heroItem = heroKey ? allItems.find((x) => x.key === heroKey) ?? allItems[0] : null;

  // Deduplicate rules whose meaning overlaps with Hero OR with the Top 3-Metric Strip
  const suppressedKeys = new Set<string>(
    [
      heroItem?.key ?? null,
      heroItem?.key === "insight-recurring-friction" ? "guidance-series-reliability" : null,
      heroItem?.key === "insight-recurring-friction" ? "guidance-repeated-commitment" : null,
      heroItem?.key === "guidance-focus-routine-gap" ? "insight-focus-balance" : null,
      heroItem?.key === "insight-focus-balance" ? "guidance-focus-routine-gap" : null,
      insights.some((i) => i.id === "goal-alignment") ? "guidance-goal-linkage-gap" : null,
      // Top telemetry strip already shows overall Done % and Flex Days count;
      // only keep follow-through / buffer-margin if promoted as Hero (e.g. when nothing else applies)
      heroItem?.key !== "insight-follow-through" ? "insight-follow-through" : null,
      heroItem?.key !== "guidance-buffer-margin" && pace && pace.bufferDaysRemaining > 4
        ? "guidance-buffer-margin"
        : null,
    ].filter((x): x is string => Boolean(x))
  );

  const secondaryItems = allItems
    .filter((item) => !suppressedKeys.has(item.key))
    .slice(0, MAX_SURFACED_INSIGHTS);

  if (!heroItem && secondaryItems.length === 0) {
    return (
      <div className="max-w-[1120px] mx-auto w-full min-w-0 px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8">
        <PlaceholderExperience
          icon={MessageSquare}
          title="No clear pattern yet"
          message="Add a focus task or complete a few steps—your mentor will show simple next steps based on your habits."
        />
      </div>
    );
  }

  const handleApplyProposal = async (seriesId: string, targetDays: number[]) => {
    soundEngine.playConfirmation();
    const { error: err } = await updateSeriesRecurrence(seriesId, targetDays);
    if (err) {
      toast({
        title: "Could not update routine days",
        description: "Please try again.",
        variant: "destructive",
      });
      throw err;
    }
    toast({
      title: "Schedule updated",
      description: "Your routine days have been updated.",
    });
  };

  const handlePauseRoutine = async (seriesId: string) => {
    setPausingSeriesId(seriesId);
    soundEngine.playTap();
    const { error: err } = await pauseSeries(seriesId);
    setPausingSeriesId(null);
    if (err) {
      toast({
        title: "Could not pause routine",
        description: "Please try again.",
        variant: "destructive",
      });
      throw err;
    }
    toast({
      title: "Routine paused",
      description: "Paused this repeating routine for now.",
    });
  };

  const followThroughRate =
    followThrough.total > 0
      ? Math.round((followThrough.completed / followThrough.total) * 100)
      : null;

  const visibleSecondary = showAllPatterns
    ? secondaryItems
    : secondaryItems.slice(0, 2);

  const guideFirstName = profile?.username?.trim().split(/\s+/)[0] || "";
  const guideHeading =
    pace?.paceStatus === "complete"
      ? "Goal complete"
      : recurring && rebalanceProposal
        ? `Watch ${rebalanceProposal.fromDayLabel}s`
        : pace && pace.horizonExtensionDays > 0
          ? `${pace.horizonExtensionDays}d behind target`
          : momentum?.comparison && momentum.comparison.delta > 0.05
            ? "Picking up pace"
            : guideFirstName
              ? `Your week, ${guideFirstName}`
              : "Your week";

  return (
    <motion.div
      variants={shouldReduceMotion ? undefined : containerVariants}
      initial={shouldReduceMotion ? false : "hidden"}
      animate="visible"
      className="max-w-[1120px] mx-auto w-full min-w-0 overflow-x-clip isolate px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8 space-y-8"
    >
      <PageHeader title={guideHeading} />

      {/* ── 1. GLANCEABLE TELEMETRY STRIP (UNBOXED HAIRLINE TRIO) ── */}
      <motion.div
        variants={shouldReduceMotion ? undefined : itemVariants}
        className="grid grid-cols-3 divide-x divide-border/50 border-y border-border/50 py-3.5 min-w-0"
      >
        <div className="pr-3 sm:pr-5 min-w-0">
          <span className="text-[13px] font-medium text-muted-foreground block leading-tight">
            Done
          </span>
          <span className="text-lg sm:text-2xl font-semibold font-mono tabular-nums text-foreground mt-1 block">
            {followThroughRate !== null ? `${followThroughRate}%` : "Day 1"}
          </span>
          <span className="text-[13px] text-muted-foreground mt-0.5 block leading-tight truncate">
            {followThrough.total > 0
              ? `${followThrough.completed}/${followThrough.total} tasks`
              : "Starting"}
          </span>
        </div>

        <div className="px-3 sm:px-5 min-w-0">
          <span className="text-[13px] font-medium text-muted-foreground block leading-tight">
            Extra days
          </span>
          <span className="text-lg sm:text-2xl font-semibold font-mono tabular-nums text-kinetic-ink mt-1 block">
            {pace ? `${pace.bufferDaysRemaining} of ${pace.bufferDaysTotal}` : `${bufferTotalFallback} of ${bufferTotalFallback}`}
          </span>
          <span className="text-[13px] text-muted-foreground mt-0.5 block leading-tight truncate">
            wiggle room
          </span>
        </div>

        <div className="pl-3 sm:pl-5 min-w-0">
          <span className="text-[13px] font-medium text-muted-foreground block leading-tight">
            Goal pace
          </span>
          <span className="text-lg sm:text-2xl font-semibold font-mono tabular-nums text-foreground mt-1 block">
            {pace ? `${Math.round(pace.paceRatio * 100)}%` : "Active"}
          </span>
          <span className="text-[13px] text-muted-foreground mt-0.5 block leading-tight truncate">
            {pace ? (pace.paceRatio >= 0.9 ? "On pace" : "Behind") : `${activeHorizonDays}-day goal`}
          </span>
        </div>
      </motion.div>

      {/* ── 2. SINGLE PRIORITY HERO RECOMMENDATION (SCULPTURAL SPOTLIGHT) ── */}
      {heroItem && (
        <motion.section
          variants={shouldReduceMotion ? undefined : itemVariants}
          aria-labelledby="primary-insight-heading"
          className="isolate rounded-[20px] border border-border bg-card p-6 space-y-4 min-w-0 overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <span
              className={cn(
                "text-[13px] font-semibold px-2.5 py-0.5 rounded-[12px]",
                heroItem.accent === "emerald"
                  ? "bg-primary/10 text-kinetic-ink"
                  : "bg-muted text-foreground"
              )}
            >
              {heroItem.categoryLabel}
            </span>

            {heroItem.badgeText && (
              <span className="text-xs font-mono font-semibold text-muted-foreground tabular-nums">
                {heroItem.badgeText}
              </span>
            )}
          </div>

          <div className="space-y-1.5 min-w-0">
            <h2
              id="primary-insight-heading"
              className="text-base sm:text-lg font-semibold tracking-tight text-foreground leading-snug break-words"
            >
              {heroItem.observation}
            </h2>
            {heroItem.evidence && (
              <p className="text-[13px] sm:text-sm text-muted-foreground leading-relaxed break-words">
                {heroItem.evidence}
              </p>
            )}
          </div>

          {/* Unboxed Earlier vs. Recent Progress Tracks */}
          {heroItem.comparison && (
            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-border/40 min-w-0">
              <div className="space-y-1.5 min-w-0">
                <div className="flex justify-between gap-1 text-[13px] text-muted-foreground font-medium">
                  <span>Earlier</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(heroItem.comparison.previousRate * 100)}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-muted-foreground/45"
                    style={{ width: `${Math.round(heroItem.comparison.previousRate * 100)}%` }}
                  />
                </div>
              </div>
              <div className="space-y-1.5 min-w-0">
                <div className="flex justify-between gap-1 text-[13px] text-kinetic-ink font-semibold">
                  <span>Recent</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(heroItem.comparison.recentRate * 100)}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-primary/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${Math.round(heroItem.comparison.recentRate * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Working Next Step + Direct Pill Action CTA */}
          <div className="pt-3.5 border-t border-border/60 space-y-3 min-w-0">
            <p className="text-[13px] sm:text-sm font-medium text-foreground/90 leading-relaxed break-words">
              <span className="font-semibold text-foreground">Next step: </span>
              {heroItem.adjustment}
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              {rebalanceProposal &&
              (heroItem.key === "insight-recurring-friction" ||
                heroItem.key === "guidance-weekday-miss-pattern" ||
                heroItem.key === "guidance-series-reliability") ? (
                <>
                  <Button
                    size="sm"
                    onClick={() => setRebalanceOpen(true)}
                    className="min-h-[44px] px-5 text-[13px] font-medium tracking-tight gap-1.5 rounded-[12px] bg-primary hover:bg-primary-hover text-primary-foreground transition-colors duration-150 active:scale-[0.98]"
                  >
                    <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {rebalanceProposal.actionMode === "trim"
                        ? `Drop ${rebalanceProposal.fromDayLabel}`
                        : `Move ${rebalanceProposal.fromDayLabel} → ${rebalanceProposal.toDayLabel}`}
                    </span>
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    disabled={pausingSeriesId === rebalanceProposal.seriesId}
                    onClick={() => void handlePauseRoutine(rebalanceProposal.seriesId)}
                    className="min-h-[44px] px-4 text-[13px] font-medium tracking-tight gap-1.5 rounded-[12px] transition-colors duration-150 active:scale-[0.98]"
                  >
                    <Pause className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>{pausingSeriesId === rebalanceProposal.seriesId ? "Pausing…" : "Pause Routine"}</span>
                  </Button>
                </>
              ) : heroItem.onAction ? (
                <Button
                  size="sm"
                  onClick={() => {
                    soundEngine.playTap();
                    heroItem.onAction?.();
                  }}
                  className="min-h-[44px] px-5 text-[13px] font-medium tracking-tight gap-1.5 rounded-[12px] bg-primary hover:bg-primary-hover text-primary-foreground transition-colors duration-150 active:scale-[0.98]"
                >
                  <span>{heroItem.actionLabel}</span>
                  <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
                </Button>
              ) : (
                <Button
                  asChild
                  size="sm"
                  className="min-h-[44px] px-5 text-[13px] font-medium tracking-tight gap-1.5 rounded-[12px] bg-primary hover:bg-primary-hover text-primary-foreground transition-colors duration-150 active:scale-[0.98]"
                >
                  <Link to={heroItem.actionDestination || "/quests"}>
                    <span>{heroItem.actionLabel}</span>
                    <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </motion.section>
      )}

      {/* ── 3. OTHER SIGNALS (UNBOXED EDITORIAL HAIRLINE FEED) ── */}
      {secondaryItems.length > 0 && (
        <motion.section
          variants={shouldReduceMotion ? undefined : itemVariants}
          aria-label="Other observed patterns"
          className="space-y-2.5 min-w-0"
        >
          <div className="px-1 flex items-center justify-between gap-2">
            <span className="text-[12px] font-mono uppercase tracking-[0.06em] text-muted-foreground">
              Other Signals
            </span>
            <span className="text-[12px] font-mono text-muted-foreground tabular-nums rounded-full bg-muted/60 px-2 py-0.5">
              {secondaryItems.length}
            </span>
          </div>

          <div className="divide-y divide-border/50 border-t border-b border-border/50">
            <AnimatePresence initial={false}>
              {visibleSecondary.map((item) => (
                <motion.div
                  key={item.key}
                  initial={shouldReduceMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="isolate py-4 px-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 hover:bg-muted/15 transition-colors min-w-0"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span
                        className={cn(
                          "text-[13px] font-semibold",
                          item.accent === "emerald"
                            ? "text-kinetic-ink"
                            : "text-muted-foreground"
                        )}
                      >
                        {item.categoryLabel}
                      </span>
                      {item.badgeText && (
                        <span className="text-[12px] font-mono text-muted-foreground tabular-nums">
                          · {item.badgeText}
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-semibold text-foreground leading-snug break-words">
                      {item.observation}
                    </h3>

                    <p className="text-[13px] text-muted-foreground leading-relaxed break-words">
                      {item.adjustment}
                    </p>
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      soundEngine.playTap();
                      if (item.onAction) {
                        item.onAction();
                      } else if (item.actionDestination) {
                        navigate(item.actionDestination);
                      }
                    }}
                    className="w-full sm:w-auto min-h-[44px] px-4 text-[13px] shrink-0 gap-1.5 rounded-full border-border/80 font-medium transition-[transform,colors] duration-150 active:scale-[0.97] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span>{item.actionLabel}</span>
                    <ArrowRight className="size-3 shrink-0" aria-hidden="true" />
                  </Button>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {secondaryItems.length > 2 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowAllPatterns((prev) => !prev)}
              className="w-full min-h-[44px] rounded-full text-[13px] font-medium text-kinetic-ink hover:bg-muted/25 flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-expanded={showAllPatterns}
            >
              <span>
                {showAllPatterns
                  ? "Show fewer"
                  : `Show ${secondaryItems.length - 2} more`}
              </span>
              <ChevronDown
                className={cn(
                  "size-3.5 transition-transform duration-200",
                  showAllPatterns && "rotate-180"
                )}
              />
            </Button>
          )}
        </motion.section>
      )}

      {rebalanceProposal && (
        <AutoRebalanceModal
          open={rebalanceOpen}
          onOpenChange={setRebalanceOpen}
          proposal={rebalanceProposal}
          onApplyProposal={handleApplyProposal}
          onPauseRoutine={handlePauseRoutine}
        />
      )}
    </motion.div>
  );
}

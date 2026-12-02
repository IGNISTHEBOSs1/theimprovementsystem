import { type Quest, getQuestRole } from "@/types/quest";
import { deriveResolvedAt } from "@/lib/trajectory";

export type InsightCategory =
  | "momentum"
  | "follow-through"
  | "recurring-friction"
  | "goal-alignment"
  | "cadence-stability"
  | "focus-balance";

export interface Insight {
  id: string;
  category: InsightCategory;
  categoryLabel: string;
  observation: string;
  evidence: string;
  interpretation?: string;
  adjustment?: string;
  ratio?: { value: number; total: number };
  comparison?: {
    recentRate: number;
    previousRate: number;
    recentCompleted: number;
    recentTotal: number;
    previousCompleted: number;
    previousTotal: number;
    delta: number;
  };
  strength: number;
}

const MIN_SAMPLE = 3;
const MIN_MOMENTUM_SWING = 0.15;

function rate(completed: number, total: number): number {
  return total > 0 ? completed / total : 0;
}

function momentumInsight(quests: Quest[]): Insight | null {
  const resolved = [...quests.filter((q) => q.linkedToGoal && (q.completed || q.failed))].sort(
    (a, b) => deriveResolvedAt(a).localeCompare(deriveResolvedAt(b))
  );
  if (resolved.length < MIN_SAMPLE * 2) return null;

  const mid = Math.floor(resolved.length / 2);
  const previous = resolved.slice(0, mid);
  const recent = resolved.slice(mid);

  const previousRate = rate(previous.filter((q) => q.completed).length, previous.length);
  const recentRate = rate(recent.filter((q) => q.completed).length, recent.length);
  const delta = recentRate - previousRate;
  if (Math.abs(delta) < MIN_MOMENTUM_SWING) return null;

  const recentCompleted = recent.filter((q) => q.completed).length;

  return {
    id: "momentum",
    category: "momentum",
    categoryLabel: "Momentum",
    observation:
      delta > 0
        ? "Your goal completion rate is trending up."
        : "Your goal completion rate slipped recently.",
    evidence: `${recentCompleted} of ${recent.length} recent goal tasks done, vs ${previous.filter((q) => q.completed).length} of ${previous.length} earlier.`,
    adjustment:
      delta > 0
        ? "Hold this steady daily pace without adding extra tasks."
        : "Shrink today's main task size so it fits easily inside your focus window.",
    comparison: {
      recentRate,
      previousRate,
      recentCompleted,
      recentTotal: recent.length,
      previousCompleted: previous.filter((q) => q.completed).length,
      previousTotal: previous.length,
      delta,
    },
    strength: Math.abs(delta) * Math.min(Math.min(recent.length, previous.length) / 6, 1),
  };
}

function cadenceStabilityInsight(quests: Quest[]): Insight | null {
  const resolved = [...quests.filter((q) => q.completed || q.failed)].sort(
    (a, b) => deriveResolvedAt(a).localeCompare(deriveResolvedAt(b))
  );
  if (resolved.length < MIN_SAMPLE * 2) return null;

  const mid = Math.floor(resolved.length / 2);
  const previous = resolved.slice(0, mid);
  const recent = resolved.slice(mid);

  const previousRate = rate(previous.filter((q) => q.completed).length, previous.length);
  const recentRate = rate(recent.filter((q) => q.completed).length, recent.length);
  const delta = recentRate - previousRate;

  if (Math.abs(delta) >= MIN_MOMENTUM_SWING || recentRate < 0.78) return null;

  const recentCompleted = recent.filter((q) => q.completed).length;
  return {
    id: "cadence-stability",
    category: "cadence-stability",
    categoryLabel: "Steady Pace",
    observation: `Your follow-through is holding steady at ${Math.round(recentRate * 100)}%.`,
    evidence: `${recentCompleted} of ${recent.length} recent tasks completed.`,
    adjustment: "Stick to your current daily schedule—no changes needed.",
    ratio: { value: recentCompleted, total: recent.length },
    strength: recentRate * 0.65,
  };
}

function followThroughInsight(quests: Quest[]): Insight | null {
  const resolved = quests.filter((q) => q.completed || q.failed);
  if (resolved.length < MIN_SAMPLE) return null;

  const completed = resolved.filter((q) => q.completed).length;
  const r = rate(completed, resolved.length);

  return {
    id: "follow-through",
    category: "follow-through",
    categoryLabel: "Follow-Through",
    observation: `You finish ${Math.round(r * 100)}% of the tasks you start.`,
    evidence: `${completed} of ${resolved.length} commitments completed.`,
    adjustment:
      r >= 0.8
        ? "Keep guarding your daily focus window."
        : "Finish your single Primary Focus before adding extra routines.",
    ratio: { value: completed, total: resolved.length },
    strength: Math.min(resolved.length / 12, 1) * 0.52,
  };
}

function recurringFrictionInsight(quests: Quest[]): Insight | null {
  const missed = quests.filter((q) => q.failed);
  if (missed.length < MIN_SAMPLE) return null;

  const recurringMissed = missed.filter((q) => q.seriesId).length;
  const share = rate(recurringMissed, missed.length);
  if (share < 0.6) return null;

  return {
    id: "recurring-friction",
    category: "recurring-friction",
    categoryLabel: "Repeating Habits",
    observation: "Most of your misses come from repeating routines.",
    evidence: `${recurringMissed} of your last ${missed.length} misses were recurring routines.`,
    adjustment: "Drop a tough day or pause one routine that keeps getting skipped.",
    ratio: { value: recurringMissed, total: missed.length },
    strength: share * Math.min(missed.length / 8, 1) + 0.1,
  };
}

function focusBalanceInsight(quests: Quest[]): Insight | null {
  const resolved = quests.filter((q) => q.completed || q.failed);
  const focus = resolved.filter((q) => getQuestRole(q) === "focus");
  const routines = resolved.filter((q) => getQuestRole(q) === "routine");
  if (focus.length < 2 || routines.length < 3) return null;

  const focusRate = rate(focus.filter((q) => q.completed).length, focus.length);
  const routineRate = rate(routines.filter((q) => q.completed).length, routines.length);
  const gap = routineRate - focusRate;
  if (gap < 0.25) return null;

  return {
    id: "focus-balance",
    category: "focus-balance",
    categoryLabel: "Focus Balance",
    observation: "Small routines are getting done more often than your Primary Focus.",
    evidence: `${Math.round(focusRate * 100)}% on Primary Focus vs ${Math.round(routineRate * 100)}% on routines.`,
    adjustment: "Start your Primary Focus block first in your daily window before routines.",
    strength: gap * Math.min(focus.length / 6, 1) + 0.08,
  };
}

function goalAlignmentInsight(quests: Quest[]): Insight | null {
  const resolved = quests.filter((q) => q.completed || q.failed);
  const linked = resolved.filter((q) => q.linkedToGoal);
  const unlinked = resolved.filter((q) => !q.linkedToGoal);
  if (linked.length < MIN_SAMPLE || unlinked.length < MIN_SAMPLE) return null;

  const linkedRate = rate(linked.filter((q) => q.completed).length, linked.length);
  const unlinkedRate = rate(unlinked.filter((q) => q.completed).length, unlinked.length);
  const gap = linkedRate - unlinkedRate;
  if (Math.abs(gap) < 0.2) return null;

  return gap < 0
    ? {
        id: "goal-alignment",
        category: "goal-alignment",
        categoryLabel: "Goal Steps",
        observation: "Goal tasks are harder to finish than everyday tasks.",
        evidence: `${Math.round(linkedRate * 100)}% on goal tasks vs ${Math.round(unlinkedRate * 100)}% elsewhere.`,
        adjustment: "Break goal steps into smaller 30–45 minute daily blocks.",
        strength: Math.abs(gap) * Math.min(Math.min(linked.length, unlinked.length) / 8, 1),
      }
    : {
        id: "goal-alignment",
        category: "goal-alignment",
        categoryLabel: "Goal Steps",
        observation: "You finish goal tasks more reliably than unrelated tasks.",
        evidence: `${Math.round(linkedRate * 100)}% on goal tasks vs ${Math.round(unlinkedRate * 100)}% elsewhere.`,
        adjustment: "Keep linking your daily tasks directly to your 90-day focus.",
        strength: Math.abs(gap) * Math.min(Math.min(linked.length, unlinked.length) / 8, 1),
      };
}

export function deriveInsights(quests: Quest[]): Insight[] {
  const safeQuests = Array.isArray(quests) ? quests.filter(Boolean) : [];
  const insights: Insight[] = [];

  const builders = [
    momentumInsight,
    cadenceStabilityInsight,
    followThroughInsight,
    recurringFrictionInsight,
    focusBalanceInsight,
    goalAlignmentInsight,
  ];

  for (const build of builders) {
    try {
      const res = build(safeQuests);
      if (res) insights.push(res);
    } catch {
      /* ignore */
    }
  }

  return insights;
}

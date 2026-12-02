import type { Quest } from "@/types/quest";
import { deriveResolvedAt } from "@/lib/trajectory";
import { toServerLocalDate } from "@/lib/serverTime";

const MIN_SERIES_SAMPLE = 3; // resolved occurrences needed before a series' pattern counts
const MIN_DAY_SAMPLE = 2; // resolved occurrences on a specific weekday before that day's rate counts

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface RebalanceProposal {
  actionMode: "move" | "trim";
  seriesId: string;
  questTitle: string;
  fromDay: number;
  toDay: number;
  fromDayLabel: string;
  toDayLabel: string;
  fromDayRate: number; // 0-1, this series' completion rate on fromDay
  toDayRate: number; // 0-1, destination day's rate (or average remaining-day rate when trimming)
  fromDaySample: number;
  currentDays: number[];
}

interface WeekdayStat {
  completed: number;
  total: number;
}

function weekdayOf(quest: Quest, timezone: string): number {
  return toServerLocalDate(new Date(deriveResolvedAt(quest)), timezone).weekday;
}

/**
 * Proposes either:
 * 1) Moving ONE recurring series' worst-performing scheduled weekday to a higher-performing unscheduled weekday ("move"), OR
 * 2) When all 7 days are scheduled (common for onboarding daily routines), dropping the single high-friction weekday ("trim")
 *    so daily schedule matches real-world capacity and preserves the ±10% buffer.
 */
export function computeRebalanceProposal(quests: Quest[], timezone: string): RebalanceProposal | null {
  const safeQuests = Array.isArray(quests) ? quests.filter(Boolean) : [];
  const resolved = safeQuests.filter(
    (q) => (q.completed || q.failed) && q.seriesId && q.recurrenceDays?.length
  );

  const globalByDay = new Map<number, WeekdayStat>();
  for (const q of resolved) {
    const day = weekdayOf(q, timezone);
    const stat = globalByDay.get(day) ?? { completed: 0, total: 0 };
    stat.total += 1;
    if (q.completed) stat.completed += 1;
    globalByDay.set(day, stat);
  }

  const bySeries = new Map<string, Quest[]>();
  for (const q of resolved) {
    const arr = bySeries.get(q.seriesId!) ?? [];
    arr.push(q);
    bySeries.set(q.seriesId!, arr);
  }

  let best: { proposal: RebalanceProposal; frictionScore: number } | null = null;

  for (const [seriesId, occurrences] of bySeries) {
    if (occurrences.length < MIN_SERIES_SAMPLE) continue;
    const recurrenceDays = occurrences[occurrences.length - 1].recurrenceDays ?? [];
    if (recurrenceDays.length < 2) continue;

    const byDay = new Map<number, WeekdayStat>();
    for (const q of occurrences) {
      const day = weekdayOf(q, timezone);
      const stat = byDay.get(day) ?? { completed: 0, total: 0 };
      stat.total += 1;
      if (q.completed) stat.completed += 1;
      byDay.set(day, stat);
    }

    let worstDay: number | null = null;
    let worstRate = Infinity;
    let worstSample = 0;
    for (const day of recurrenceDays) {
      const stat = byDay.get(day);
      if (!stat || stat.total < MIN_DAY_SAMPLE) continue;
      const rate = stat.completed / stat.total;
      if (rate < worstRate) {
        worstRate = rate;
        worstDay = day;
        worstSample = stat.total;
      }
    }
    if (worstDay === null || worstRate >= 0.5) continue;

    // Look for an unscheduled candidate weekday with stronger reliability
    let bestCandidateDay: number | null = null;
    let bestCandidateRate = -Infinity;
    for (let day = 0; day < 7; day++) {
      if (recurrenceDays.includes(day)) continue;
      const seriesStat = byDay.get(day);
      const rate =
        seriesStat && seriesStat.total >= MIN_DAY_SAMPLE
          ? seriesStat.completed / seriesStat.total
          : (globalByDay.get(day)?.total ?? 0) >= MIN_DAY_SAMPLE
            ? globalByDay.get(day)!.completed / globalByDay.get(day)!.total
            : 0.5;
      if (rate > bestCandidateRate) {
        bestCandidateRate = rate;
        bestCandidateDay = day;
      }
    }

    const questTitle = occurrences[occurrences.length - 1].title;
    const frictionScore =
      (worstRate === 0 ? 1 : 1 - worstRate) * Math.min(worstSample / 5, 1);

    if (bestCandidateDay !== null && bestCandidateRate > worstRate) {
      const proposal: RebalanceProposal = {
        actionMode: "move",
        seriesId,
        questTitle,
        fromDay: worstDay,
        toDay: bestCandidateDay,
        fromDayLabel: WEEKDAY_LABELS[worstDay],
        toDayLabel: WEEKDAY_LABELS[bestCandidateDay],
        fromDayRate: worstRate,
        toDayRate: bestCandidateRate,
        fromDaySample: worstSample,
        currentDays: recurrenceDays,
      };
      if (!best || frictionScore > best.frictionScore) {
        best = { proposal, frictionScore };
      }
      continue;
    }

    // If all 7 days (or all available slots) are scheduled, propose trimming the worst day
    if (recurrenceDays.length >= 6) {
      const remaining = occurrences.filter((q) => weekdayOf(q, timezone) !== worstDay);
      const remainingRate =
        remaining.length > 0
          ? remaining.filter((q) => q.completed).length / remaining.length
          : 0.75;
      if (remainingRate > worstRate + 0.15) {
        const proposal: RebalanceProposal = {
          actionMode: "trim",
          seriesId,
          questTitle,
          fromDay: worstDay,
          toDay: worstDay,
          fromDayLabel: WEEKDAY_LABELS[worstDay],
          toDayLabel: `${recurrenceDays.length - 1}d/wk`,
          fromDayRate: worstRate,
          toDayRate: remainingRate,
          fromDaySample: worstSample,
          currentDays: recurrenceDays,
        };
        if (!best || frictionScore > best.frictionScore) {
          best = { proposal, frictionScore };
        }
      }
    }
  }

  return best?.proposal ?? null;
}

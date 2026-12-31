import type { Quest } from "@/types/quest";
import {
  confidenceFromCount,
  evidenceTierFromConfidence,
  reconstructGuideEvidence,
  type ConfidenceTier,
  type EvidenceTier,
  type GuideContextOptions,
} from "@/lib/guideEvidence";

const MIN_SERIES_SAMPLE = 3; // resolved occurrences needed before a series' pattern counts
const MIN_DAY_SAMPLE = 2; // resolved occurrences on a specific weekday before that day's rate counts
const MIN_IMPROVEMENT_GAP = 0.15;
const MIN_GLOBAL_FALLBACK_RATE = 0.8;

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_PLURALS = [
  "Sundays",
  "Mondays",
  "Tuesdays",
  "Wednesdays",
  "Thursdays",
  "Fridays",
  "Saturdays",
];

export type RebalanceContextOptions = Omit<
  GuideContextOptions,
  "dismissedIds" | "dismissedFingerprints"
> & {
  targetSeriesId?: string;
  preferredFromDays?: number[];
};

export interface RebalanceProposal {
  actionMode: "move" | "trim";
  seriesId: string;
  questTitle: string;
  fromDay: number;
  toDay: number;
  fromDayLabel: string;
  toDayLabel: string;
  fromDayRate: number; // 0-1, this series' completion rate on fromDay
  toDayRate: number; // 0-1, real observed rate on destination day (or remaining-day rate when trimming)
  fromDaySample: number;
  toDaySample?: number;
  toDaySource?: "same-routine" | "other-routines";
  currentDays: number[];
  confidence?: ConfidenceTier;
  evidenceTier?: EvidenceTier;
  isEarlyClue?: boolean;
  caveat?: string;
}

interface WeekdayStat {
  completed: number;
  total: number;
}

interface GlobalWeekdayStat extends WeekdayStat {
  days: Set<string>;
}

/**
 * Proposes either:
 * 1) Moving ONE active (non-paused) recurring series' worst-performing scheduled weekday
 *    to an unscheduled weekday that has REAL observed evidence of higher completion ("move"), OR
 * 2) Dropping the single high-friction weekday ("trim") when remaining days have proven
 *    stronger performance and no unscheduled weekday has sufficient positive evidence.
 *
 * Never fabricates fallback rates (no synthetic 0.5 / 0.75 guesses) and excludes paused
 * series and paused calendar days.
 */
export function computeRebalanceProposal(
  quests: Quest[],
  timezone: string,
  options?: RebalanceContextOptions,
): RebalanceProposal | null {
  const bundle = reconstructGuideEvidence(quests, timezone, options);

  const globalByDay = new Map<number, GlobalWeekdayStat>();
  for (const occ of bundle.resolvedOccurrences) {
    if (!occ.seriesId) continue;
    const stat = globalByDay.get(occ.activeWeekday) ?? {
      completed: 0,
      total: 0,
      days: new Set<string>(),
    };
    stat.total += 1;
    stat.days.add(occ.activeDay);
    if (occ.outcome === "completed") stat.completed += 1;
    globalByDay.set(occ.activeWeekday, stat);
  }

  const bySeries = new Map<string, typeof bundle.resolvedOccurrences>();
  for (const occ of bundle.resolvedOccurrences) {
    if (!occ.seriesId) continue;
    const arr = bySeries.get(occ.seriesId) ?? [];
    arr.push(occ);
    bySeries.set(occ.seriesId, arr);
  }

  const preferredFromSet =
    Array.isArray(options?.preferredFromDays) && options.preferredFromDays.length > 0
      ? new Set(options.preferredFromDays)
      : null;

  let best: { proposal: RebalanceProposal; frictionScore: number } | null = null;

  for (const [seriesId, occurrences] of bySeries) {
    if (options?.targetSeriesId && seriesId !== options.targetSeriesId) continue;
    if (occurrences.length < MIN_SERIES_SAMPLE) continue;

    const seriesInfo = bundle.seriesLatest.get(seriesId);
    if (!seriesInfo || seriesInfo.isPaused) continue;

    const recurrenceDays = seriesInfo.recurrenceDays;
    if (recurrenceDays.length < 2) continue;

    const byDay = new Map<number, WeekdayStat>();
    for (const occ of occurrences) {
      const stat = byDay.get(occ.activeWeekday) ?? { completed: 0, total: 0 };
      stat.total += 1;
      if (occ.outcome === "completed") stat.completed += 1;
      byDay.set(occ.activeWeekday, stat);
    }

    let worstDay: number | null = null;
    let worstRate = Infinity;
    let worstSample = 0;
    for (const day of recurrenceDays) {
      if (preferredFromSet && !preferredFromSet.has(day)) continue;
      const stat = byDay.get(day);
      if (!stat || stat.total < MIN_DAY_SAMPLE) continue;
      const rate = stat.completed / stat.total;
      if (rate < worstRate || (rate === worstRate && stat.total > worstSample)) {
        worstRate = rate;
        worstDay = day;
        worstSample = stat.total;
      }
    }
    if (worstDay === null || worstRate >= 0.5) continue;

    // Candidate unscheduled weekdays must have real observed reliability (>= MIN_DAY_SAMPLE)
    let bestCandidateDay: number | null = null;
    let bestCandidateRate = -Infinity;
    let bestCandidateSample = 0;
    let bestCandidateSource: "same-routine" | "other-routines" = "same-routine";
    for (let day = 0; day < 7; day++) {
      if (recurrenceDays.includes(day)) continue;
      const seriesStat = byDay.get(day);
      const globalStat = globalByDay.get(day);
      let rate: number | null = null;
      let sample = 0;
      let source: "same-routine" | "other-routines" = "same-routine";
      if (seriesStat && seriesStat.total >= MIN_DAY_SAMPLE) {
        rate = seriesStat.completed / seriesStat.total;
        sample = seriesStat.total;
        source = "same-routine";
      } else if (
        globalStat &&
        globalStat.total >= MIN_DAY_SAMPLE &&
        globalStat.days.size >= MIN_DAY_SAMPLE
      ) {
        const gRate = globalStat.completed / globalStat.total;
        if (gRate >= MIN_GLOBAL_FALLBACK_RATE) {
          rate = gRate;
          sample = globalStat.total;
          source = "other-routines";
        }
      }
      if (rate === null) continue;
      if (
        rate > bestCandidateRate ||
        (rate === bestCandidateRate && source === "same-routine" && bestCandidateSource !== "same-routine") ||
        (rate === bestCandidateRate && source === bestCandidateSource && sample > bestCandidateSample)
      ) {
        bestCandidateRate = rate;
        bestCandidateDay = day;
        bestCandidateSample = sample;
        bestCandidateSource = source;
      }
    }

    const questTitle = seriesInfo.title;
    const fromDayLabel = WEEKDAY_LABELS[worstDay];
    const frictionScore =
      (worstRate === 0 ? 1 : 1 - worstRate) * Math.min(worstSample / 5, 1);
    const boundedSample = Math.min(occurrences.length, worstSample * 2);
    const confidence = confidenceFromCount(boundedSample);
    const evidenceTier = evidenceTierFromConfidence(confidence);
    const isEarlyClue = worstSample < 4;
    const earlyPrefix = isEarlyClue
      ? `Early clue from ${worstSample} ${WEEKDAY_PLURALS[worstDay]}: `
      : "";

    if (
      bestCandidateDay !== null &&
      bestCandidateRate >= worstRate + MIN_IMPROVEMENT_GAP
    ) {
      const toDayLabel = WEEKDAY_LABELS[bestCandidateDay];
      const sourceNote =
        bestCandidateSource === "other-routines"
          ? ` Your other routines finished ${Math.round(bestCandidateRate * 100)}% on ${toDayLabel} (${bestCandidateSample} checks), though you haven't run "${questTitle}" on ${toDayLabel} yet.`
          : "";
      const caveat = `${earlyPrefix}Based on ${occurrences.length} logged days for "${questTitle}" (paused days excluded).${sourceNote} If ${fromDayLabel} misses came from travel or offline days, keep your current schedule.`;
      const proposal: RebalanceProposal = {
        actionMode: "move",
        seriesId,
        questTitle,
        fromDay: worstDay,
        toDay: bestCandidateDay,
        fromDayLabel,
        toDayLabel,
        fromDayRate: worstRate,
        toDayRate: bestCandidateRate,
        fromDaySample: worstSample,
        toDaySample: bestCandidateSample,
        toDaySource: bestCandidateSource,
        currentDays: recurrenceDays,
        confidence,
        evidenceTier,
        isEarlyClue,
        caveat,
      };
      if (!best || frictionScore > best.frictionScore) {
        best = { proposal, frictionScore };
      }
      continue;
    }

    // Trim when dropping worstDay leaves >=2 observed checks on STILL-SCHEDULED weekdays with higher rate
    if (recurrenceDays.length >= 3) {
      const remaining = occurrences.filter(
        (occ) => recurrenceDays.includes(occ.activeWeekday) && occ.activeWeekday !== worstDay,
      );
      if (remaining.length >= 2) {
        const remainingRate =
          remaining.filter((occ) => occ.outcome === "completed").length / remaining.length;
        if (remainingRate >= worstRate + MIN_IMPROVEMENT_GAP) {
          const caveat = `${earlyPrefix}Based on ${occurrences.length} logged days for "${questTitle}" (paused days excluded). If ${fromDayLabel} misses came from travel or offline days, keep your current schedule.`;
          const proposal: RebalanceProposal = {
            actionMode: "trim",
            seriesId,
            questTitle,
            fromDay: worstDay,
            toDay: worstDay,
            fromDayLabel,
            toDayLabel: `${recurrenceDays.length - 1}d/wk`,
            fromDayRate: worstRate,
            toDayRate: remainingRate,
            fromDaySample: worstSample,
            toDaySample: remaining.length,
            toDaySource: "same-routine",
            currentDays: recurrenceDays,
            confidence,
            evidenceTier,
            isEarlyClue,
            caveat,
          };
          if (!best || frictionScore > best.frictionScore) {
            best = { proposal, frictionScore };
          }
        }
      }
    }
  }

  return best?.proposal ?? null;
}

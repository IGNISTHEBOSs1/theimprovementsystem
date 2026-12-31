import type { GuideFeedItem } from "@/lib/guidance";
import type { EvidenceOccurrence, GuideEvidenceBundle } from "@/lib/guideEvidence";
import { diffCalendarDays } from "@/lib/paceEngine";

export interface VisualBarRow {
  label: string;
  valuePct: number;
  display: string;
  accent: "primary" | "muted" | "danger" | "neutral";
}

export interface VisualWeekdayCell {
  short: string;
  name: string;
  ratePct: number | null;
  count: number;
  state: "strong" | "weak" | "neutral" | "empty";
}

export interface VisualTimelineCell {
  label: string;
  state: "done" | "break" | "missed" | "today";
}

export interface VisualDualDotDay {
  label: string;
  routineDone: boolean;
  goalDone: boolean;
}

export type GuideDiagram =
  | {
      kind: "bars";
      rows: VisualBarRow[];
    }
  | {
      kind: "weekdays";
      days: VisualWeekdayCell[];
      summaryLeft: string;
      summaryRight: string;
    }
  | {
      kind: "timeline";
      cells: VisualTimelineCell[];
      captionLeft: string;
      captionRight: string;
    }
  | {
      kind: "dual-dots";
      days: VisualDualDotDay[];
      topLabel: string;
      bottomLabel: string;
    }
  | {
      kind: "blocks";
      filled: number;
      total: number;
      fillTone: "primary" | "danger" | "muted" | "neutral";
      leftLabel: string;
      rightLabel: string;
    }
  | {
      kind: "chain";
      stepA: string;
      stepB: string;
      caption: string;
      tone: "danger" | "primary" | "neutral";
    }
  | {
      kind: "starter";
      focusCount: number;
      routineCount: number;
      completed: number;
      total: number;
    };

export interface GuideVisualSpec {
  headline: string;
  actionLine: string;
  uncertaintyHint: string;
  metricBadge: string;
  diagram: GuideDiagram;
}

const WEEKDAY_DISPLAY = [
  { index: 1, short: "M", name: "Mon" },
  { index: 2, short: "T", name: "Tue" },
  { index: 3, short: "W", name: "Wed" },
  { index: 4, short: "T", name: "Thu" },
  { index: 5, short: "F", name: "Fri" },
  { index: 6, short: "S", name: "Sat" },
  { index: 0, short: "S", name: "Sun" },
] as const;

function pct(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((done / total) * 100)));
}

function formatShortDay(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return dateKey;
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  });
}

function extractSeriesTitle(item: GuideFeedItem, bundle: GuideEvidenceBundle): string | null {
  if (item.targetSeriesId) {
    const found = bundle.seriesLatest.get(item.targetSeriesId)?.title;
    if (found) return found;
  }
  const match = item.observation.match(/"([^"]+)"/);
  return match?.[1] ?? null;
}

function buildWeekdayStats(
  occurrences: EvidenceOccurrence[],
  weakIndices: Set<number>,
  strongIndices: Set<number>,
): VisualWeekdayCell[] {
  const buckets = new Map<number, { done: number; total: number }>();
  for (const occ of occurrences) {
    const curr = buckets.get(occ.activeWeekday) ?? { done: 0, total: 0 };
    curr.total += 1;
    if (occ.outcome === "completed") curr.done += 1;
    buckets.set(occ.activeWeekday, curr);
  }

  return WEEKDAY_DISPLAY.map((wd) => {
    const b = buckets.get(wd.index);
    if (!b || b.total === 0) {
      return {
        short: wd.short,
        name: wd.name,
        ratePct: null,
        count: 0,
        state: "empty",
      };
    }
    const ratePct = pct(b.done, b.total);
    const state = weakIndices.has(wd.index)
      ? "weak"
      : strongIndices.has(wd.index)
        ? "strong"
        : "neutral";
    return {
      short: wd.short,
      name: wd.name,
      ratePct,
      count: b.total,
      state,
    };
  });
}

function isBroadVagueTitle(title: string): boolean {
  const trimmed = title.trim();
  if (!trimmed) return false;
  if (/\d/.test(trimmed)) return false;
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (
    words.length >= 2 &&
    /\b(one|two|three|four|five|half|single|first|intro|paragraph|sentence|email|reply|message|summary|checklist|note|card)\b/i.test(
      trimmed,
    )
  ) {
    return false;
  }
  if (/\s+(and|&|\+|\/)\s+|,|;/i.test(trimmed)) return true;
  return words.length <= 4;
}

export function buildGuideVisualSpec(
  item: GuideFeedItem,
  bundle: GuideEvidenceBundle,
): GuideVisualSpec {
  const seriesTitle = extractSeriesTitle(item, bundle);
  const shortTitle = seriesTitle ? seriesTitle.trim() : null;
  const resolved = bundle.resolvedOccurrences;
  const closedDays = bundle.closedUnpausedDays;
  const totalResolved = resolved.length;
  const completedResolved = resolved.filter((o) => o.outcome === "completed").length;
  const overallRate = totalResolved > 0 ? Math.round((completedResolved / totalResolved) * 100) : null;
  // Keep visuals calm and neutral when the user is doing well (>= 80% done).
  const isOverallStrong = overallRate !== null && overallRate >= 80;
  const softTone: "neutral" | "danger" = isOverallStrong ? "neutral" : "danger";

  switch (item.id) {
    case "off-baseline-stretch": {
      const range = item.stretchRange;
      const spanLen = range ? Math.max(1, diffCalendarDays(range.startDate, range.endDate) + 1) : 3;
      const scheduled = closedDays.filter((d) => d.isScheduledDay);
      const relevant = range
        ? scheduled.filter((d) => d.dateStr <= range.endDate).slice(-10)
        : scheduled.slice(-10);
      const cells: VisualTimelineCell[] = relevant.map((d) => {
        const inBreak = Boolean(range && d.dateStr >= range.startDate && d.dateStr <= range.endDate);
        return {
          label: formatShortDay(d.dateStr),
          state: inBreak ? "break" : d.totalCompletions > 0 ? "done" : "missed",
        };
      });
      const rangeLabel = range
        ? `${formatShortDay(range.startDate)}–${formatShortDay(range.endDate)}`
        : `${spanLen} days`;
      return {
        headline: `${spanLen}-day break noted`,
        actionLine: "Mark these days as a break",
        uncertaintyHint: "Rest counts too",
        metricBadge: `${spanLen}d break`,
        diagram: {
          kind: "timeline",
          cells:
            cells.length > 0
              ? cells
              : [
                  { label: "Before", state: "done" },
                  { label: rangeLabel, state: "break" },
                ],
          captionLeft: "Steady days before",
          captionRight: rangeLabel,
        },
      };
    }

    case "reentry-cadence": {
      const daysQuiet = item.sampleSize ?? 3;
      const range = item.stretchRange;
      const breakCount = Math.min(5, Math.max(3, daysQuiet));
      const cells: VisualTimelineCell[] = [
        { label: "Last", state: "done" },
        ...Array.from({ length: breakCount }).map((_, idx) => ({
          label: `Gap ${idx + 1}`,
          state: "break" as const,
        })),
        { label: "Today", state: "today" },
      ];
      return {
        headline: `${daysQuiet} quiet days`,
        actionLine: "Do one 5-minute step today",
        uncertaintyHint: "Nothing was reset",
        metricBadge: `${daysQuiet}d quiet`,
        diagram: {
          kind: "timeline",
          cells,
          captionLeft: range
            ? `${formatShortDay(range.startDate)}–${formatShortDay(range.endDate)}`
            : `${daysQuiet} quiet days`,
          captionRight: "Fresh start today",
        },
      };
    }

    case "reserve-turnaround": {
      const streak = Math.min(10, Math.max(4, item.sampleSize ?? 4));
      const pace = bundle.pace;
      const cells: VisualTimelineCell[] = Array.from({ length: streak }).map((_, i) => ({
        label: `Day ${i + 1}`,
        state: "done" as const,
      }));
      return {
        headline: `${item.sampleSize ?? streak} steady days held your date`,
        actionLine: "Keep doing 1 goal step today",
        uncertaintyHint: "Goal-linked days only",
        metricBadge: pace ? `${pace.bufferDaysRemaining}/${pace.bufferDaysTotal} extra` : "On pace",
        diagram: {
          kind: "timeline",
          cells,
          captionLeft: `${item.sampleSize ?? streak} goal days in a row`,
          captionRight: pace?.projectedFinishDateFormatted ?? "On pace",
        },
      };
    }

    case "binge-hangover": {
      let surgeTotal = 0;
      let surgeNextBlank = 0;
      let steadyTotal = 0;
      let steadyNextBlank = 0;
      for (let i = 0; i < closedDays.length - 1; i++) {
        const curr = closedDays[i];
        const next = closedDays[i + 1];
        if (diffCalendarDays(curr.dateStr, next.dateStr) !== 1 || !next.isScheduledDay) continue;
        if (curr.totalCompletions >= 3) {
          surgeTotal += 1;
          if (next.totalCompletions === 0) surgeNextBlank += 1;
        } else if (curr.totalCompletions >= 1) {
          steadyTotal += 1;
          if (next.totalCompletions === 0) steadyNextBlank += 1;
        }
      }
      const surgePct = pct(surgeNextBlank, surgeTotal || (item.ratio?.total ?? 1));
      const steadyPct = pct(steadyNextBlank, steadyTotal);
      return {
        headline: "Quieter days follow big days",
        actionLine: "Stop at 2 tasks on busy days",
        uncertaintyHint: "Rest after big days is normal",
        metricBadge: `${surgePct}% lighter next`,
        diagram: {
          kind: "bars",
          rows: [
            {
              label: "After 3+ task days",
              valuePct: surgePct,
              display: `${surgePct}% quiet next`,
              accent: softTone,
            },
            {
              label: "After 1–2 task days",
              valuePct: steadyPct,
              display: `${steadyPct}% quiet next`,
              accent: "primary",
            },
          ],
        },
      };
    }

    case "binge-cap":
      return {
        headline: "1 goal day counts per day",
        actionLine: "Save extra tasks for tomorrow",
        uncertaintyHint: "Calendar rule · 1 unit/day",
        metricBadge: "1/day cap",
        diagram: {
          kind: "chain",
          stepA: "2+ goal tasks today",
          stepB: "1 goal day",
          caption: "Steady daily pace works best",
          tone: "primary",
        },
      };

    case "launchpad-routine": {
      const days = closedDays;
      let withTotal = 0;
      let withFocus = 0;
      let withoutTotal = 0;
      let withoutFocus = 0;
      if (item.targetSeriesId) {
        for (const d of days) {
          if (d.focusDone + d.focusMissed === 0) continue;
          if (d.completedSeriesIds.has(item.targetSeriesId)) {
            withTotal += 1;
            if (d.focusDone > 0) withFocus += 1;
          } else if (d.missedSeriesIds.has(item.targetSeriesId)) {
            withoutTotal += 1;
            if (d.focusDone > 0) withoutFocus += 1;
          }
        }
      }
      const withPct = pct(withFocus, withTotal);
      const withoutPct = pct(withoutFocus, withoutTotal);
      return {
        headline: shortTitle ? `"${shortTitle}" lifts your focus` : "Anchor habit lifts focus",
        actionLine: shortTitle ? `Do "${shortTitle}" first on busy days` : "Lead with your anchor habit",
        uncertaintyHint: "Correlation, not strict cause",
        metricBadge: `${withPct}% vs ${withoutPct}%`,
        diagram: {
          kind: "bars",
          rows: [
            {
              label: shortTitle ? `With "${shortTitle}"` : "With habit",
              valuePct: withPct,
              display: `${withPct}% focus`,
              accent: "primary",
            },
            {
              label: "Without it",
              valuePct: withoutPct,
              display: `${withoutPct}% focus`,
              accent: "muted",
            },
          ],
        },
      };
    }

    case "drag-routine":
    case "series-reliability": {
      const sid = item.targetSeriesId;
      const own = sid ? resolved.filter((o) => o.seriesId === sid) : [];
      const others = sid ? resolved.filter((o) => o.seriesId !== sid) : resolved;
      const ownPct = pct(own.filter((o) => o.outcome === "completed").length, own.length);
      const otherPct = pct(others.filter((o) => o.outcome === "completed").length, others.length);
      const isDrag = item.id === "drag-routine";
      return {
        headline: shortTitle
          ? `"${shortTitle}" is skipped more`
          : "One routine is skipped more",
        actionLine: isDrag
          ? "Pause this routine for a week"
          : "Drop 1 day from this routine",
        uncertaintyHint: "Paused days excluded",
        metricBadge: `${ownPct}% vs ${otherPct}%`,
        diagram: {
          kind: "bars",
          rows: [
            {
              label: shortTitle || "This routine",
              valuePct: ownPct,
              display: `${ownPct}% done`,
              accent: softTone,
            },
            {
              label: isDrag ? "Other tasks" : "Your average",
              valuePct: otherPct,
              display: `${otherPct}% done`,
              accent: "primary",
            },
          ],
        },
      };
    }

    case "priority-avoidance": {
      const compLabel = item.fingerprint?.split(":")[1] || "Optional";
      const ess = resolved.filter((o) => o.priority === "Essential");
      const comp = resolved.filter((o) => o.priority === compLabel);
      const essPct = pct(ess.filter((o) => o.outcome === "completed").length, ess.length);
      const compPct = pct(comp.filter((o) => o.outcome === "completed").length, comp.length);
      return {
        headline: `${compLabel} gets done more than Essential`,
        actionLine: "Start with 5 minutes on Essential",
        uncertaintyHint: "Essential tasks may take longer",
        metricBadge: `${essPct}% vs ${compPct}%`,
        diagram: {
          kind: "bars",
          rows: [
            {
              label: "Essential",
              valuePct: essPct,
              display: `${essPct}% done`,
              accent: softTone,
            },
            {
              label: compLabel,
              valuePct: compPct,
              display: `${compPct}% done`,
              accent: "primary",
            },
          ],
        },
      };
    }

    case "post-win-coasting": {
      const missPct = item.ratio ? pct(item.ratio.value, item.ratio.total) : 50;
      return {
        headline: "Day 4 is often lighter",
        actionLine: "Keep Day 4 to 1 easy task",
        uncertaintyHint: "Planned rest days excluded",
        metricBadge: `${missPct}% lighter`,
        diagram: {
          kind: "timeline",
          cells: [
            { label: "Day 1", state: "done" },
            { label: "Day 2", state: "done" },
            { label: "Day 3", state: "done" },
            { label: "Day 4", state: "missed" },
          ],
          captionLeft: "After 3 active days",
          captionRight: `${missPct}% lighter on Day 4`,
        },
      };
    }

    case "focus-balance":
    case "focus-routine-gap": {
      const focus = resolved.filter((o) => o.role === "focus");
      const routines = resolved.filter((o) => o.role === "routine");
      const focusPct = pct(focus.filter((o) => o.outcome === "completed").length, focus.length);
      const routinePct = pct(routines.filter((o) => o.outcome === "completed").length, routines.length);
      return {
        headline: "Routines get done more than focus",
        actionLine: "Start your main focus first",
        uncertaintyHint: "Offline work not logged",
        metricBadge: `${focusPct}% vs ${routinePct}%`,
        diagram: {
          kind: "bars",
          rows: [
            {
              label: "Main focus",
              valuePct: focusPct,
              display: `${focusPct}% done`,
              accent: softTone,
            },
            {
              label: "Routines",
              valuePct: routinePct,
              display: `${routinePct}% done`,
              accent: "primary",
            },
          ],
        },
      };
    }

    case "weekday-weekend-split": {
      const wk = resolved.filter((o) => o.activeWeekday >= 1 && o.activeWeekday <= 5);
      const we = resolved.filter((o) => o.activeWeekday === 0 || o.activeWeekday === 6);
      const wkPct = pct(wk.filter((o) => o.outcome === "completed").length, wk.length);
      const wePct = pct(we.filter((o) => o.outcome === "completed").length, we.length);
      const weekendDrop = wkPct >= wePct;
      const weakSet = weekendDrop ? new Set([0, 6]) : new Set([1, 2, 3, 4, 5]);
      const strongSet = weekendDrop ? new Set([1, 2, 3, 4, 5]) : new Set([0, 6]);
      return {
        headline: weekendDrop ? "Weekdays are steadier" : "Weekends are steadier",
        actionLine: weekendDrop
          ? "Keep weekends to 1 routine"
          : "Move 1 routine to the weekend",
        uncertaintyHint: "Travel weeks may shift this",
        metricBadge: `${wkPct}% vs ${wePct}%`,
        diagram: {
          kind: "weekdays",
          days: buildWeekdayStats(resolved, isOverallStrong ? new Set() : weakSet, strongSet),
          summaryLeft: `Mon–Fri ${wkPct}%`,
          summaryRight: `Sat–Sun ${wePct}%`,
        },
      };
    }

    case "midweek-crash": {
      const early = resolved.filter((o) => o.activeWeekday === 1 || o.activeWeekday === 2);
      const late = resolved.filter((o) => [4, 5, 6, 0].includes(o.activeWeekday));
      const earlyPct = pct(early.filter((o) => o.outcome === "completed").length, early.length);
      const latePct = pct(late.filter((o) => o.outcome === "completed").length, late.length);
      return {
        headline: "Early week is steadier",
        actionLine: "Drop 1 routine off Thu–Sat",
        uncertaintyHint: "Busy weeks may shift this",
        metricBadge: `${earlyPct}% → ${latePct}%`,
        diagram: {
          kind: "weekdays",
          days: buildWeekdayStats(
            resolved,
            isOverallStrong ? new Set() : new Set([4, 5, 6, 0]),
            new Set([1, 2]),
          ),
          summaryLeft: `Mon–Tue ${earlyPct}%`,
          summaryRight: `Thu–Sun ${latePct}%`,
        },
      };
    }

    case "weekday-miss-pattern": {
      const dayName = item.fingerprint?.split(":")[1] || "One day";
      const weekdayLookup: Record<string, number> = {
        Sunday: 0,
        Monday: 1,
        Tuesday: 2,
        Wednesday: 3,
        Thursday: 4,
        Friday: 5,
        Saturday: 6,
      };
      const targetIdx = weekdayLookup[dayName];
      const weakSet =
        !isOverallStrong && targetIdx !== undefined ? new Set([targetIdx]) : new Set<number>();
      return {
        headline: `${dayName} is your lightest day`,
        actionLine: `Move 1 task off ${dayName}`,
        uncertaintyHint: `From ${item.sampleSize ?? 0} skipped tasks`,
        metricBadge: `${dayName.slice(0, 3)} light`,
        diagram: {
          kind: "weekdays",
          days: buildWeekdayStats(resolved, weakSet, new Set()),
          summaryLeft: `${dayName} lightest`,
          summaryRight: `${item.sampleSize ?? 0} skipped`,
        },
      };
    }

    case "late-night-hangover": {
      let latePairs = 0;
      let lateBlank = 0;
      let earlyPairs = 0;
      let earlyBlank = 0;
      for (let i = 0; i < closedDays.length - 1; i++) {
        const curr = closedDays[i];
        const next = closedDays[i + 1];
        if (
          diffCalendarDays(curr.dateStr, next.dateStr) !== 1 ||
          !next.isScheduledDay ||
          curr.totalCompletions === 0 ||
          curr.hasClusteredTimestamps ||
          curr.latestCompletionLogicalHour === null
        ) {
          continue;
        }
        if (curr.latestCompletionLogicalHour >= 21.5) {
          latePairs += 1;
          if (next.totalCompletions === 0) lateBlank += 1;
        } else if (curr.latestCompletionLogicalHour < 20.5) {
          earlyPairs += 1;
          if (next.totalCompletions === 0) earlyBlank += 1;
        }
      }
      const latePct = pct(lateBlank, latePairs || (item.ratio?.total ?? 1));
      const earlyPct = pct(earlyBlank, earlyPairs);
      return {
        headline: "Earlier check-offs lead to steadier next days",
        actionLine: "Check off 1 task before dinner",
        uncertaintyHint: "Uses tap time, not work time",
        metricBadge: `${latePct}% quiet next`,
        diagram: {
          kind: "bars",
          rows: [
            {
              label: "After 9:30 PM",
              valuePct: latePct,
              display: `${latePct}% quiet next`,
              accent: softTone,
            },
            {
              label: "Earlier",
              valuePct: earlyPct,
              display: `${earlyPct}% quiet next`,
              accent: "primary",
            },
          ],
        },
      };
    }

    case "comeback-pattern": {
      const done = item.ratio?.value ?? 1;
      const total = item.ratio?.total ?? Math.max(done, 3);
      const isFocus = item.fingerprint === "comeback-pattern:focus";
      return {
        headline: shortTitle
          ? `"${shortTitle}" restarts you well`
          : isFocus
            ? "Main focus restarts you well"
            : "Small starts bring you back",
        actionLine: shortTitle
          ? `Start back with "${shortTitle}"`
          : "Start back with 1 easy task",
        uncertaintyHint: `From ${total} breaks`,
        metricBadge: `${done}/${total} restarts`,
        diagram: {
          kind: "blocks",
          filled: done,
          total,
          fillTone: "primary",
          leftLabel: "Restarts using this",
          rightLabel: `${done} of ${total}`,
        },
      };
    }

    case "broad-task-friction": {
      const roleWord = item.fingerprint?.split(":")[1] === "one-shot" ? "one-shot" : "focus";
      const scoped =
        roleWord === "focus"
          ? resolved.filter((o) => o.role === "focus")
          : resolved.filter((o) => o.role === "routine" && !o.seriesId);
      const broad = scoped.filter((o) => isBroadVagueTitle(o.title));
      const concrete = scoped.filter((o) => !isBroadVagueTitle(o.title));
      const broadPct = pct(broad.filter((o) => o.outcome === "completed").length, broad.length);
      const concretePct = pct(concrete.filter((o) => o.outcome === "completed").length, concrete.length);
      return {
        headline: "Clear task titles finish more",
        actionLine: "Add a time limit to broad tasks",
        uncertaintyHint: "Sized tasks may be smaller",
        metricBadge: `${concretePct}% vs ${broadPct}%`,
        diagram: {
          kind: "bars",
          rows: [
            {
              label: "Clear size or time",
              valuePct: concretePct,
              display: `${concretePct}% done`,
              accent: "primary",
            },
            {
              label: "Open-ended titles",
              valuePct: broadPct,
              display: `${broadPct}% done`,
              accent: softTone,
            },
          ],
        },
      };
    }

    case "silent-deferral-loop": {
      const missed = item.ratio?.value ?? 0;
      const total = item.ratio?.total ?? Math.max(missed, 3);
      return {
        headline: "Moved tasks often stay open",
        actionLine: "Shrink the task before moving it",
        uncertaintyHint: "Travel moves included",
        metricBadge: `${missed}/${total} open`,
        diagram: {
          kind: "blocks",
          filled: missed,
          total,
          fillTone: softTone,
          leftLabel: "Moved then still open",
          rightLabel: `${missed} of ${total}`,
        },
      };
    }

    case "repeated-commitment": {
      const isStalled = item.fingerprint?.includes(":stalled:");
      const title = shortTitle || "This task";
      const count = item.sampleSize ?? 3;
      return {
        headline: isStalled
          ? `"${title}" stayed open ${count}×`
          : `"${title}" added ${count}×`,
        actionLine: isStalled
          ? "Shrink it to a 5-minute step"
          : "Make it a repeating routine",
        uncertaintyHint: "Grouped by matching title",
        metricBadge: `Added ${count}×`,
        diagram: {
          kind: "blocks",
          filled: Math.min(count, 8),
          total: Math.min(count, 8),
          fillTone: isStalled ? softTone : "primary",
          leftLabel: isStalled ? "Added & mostly open" : "Added as one-offs",
          rightLabel: `${count} times`,
        },
      };
    }

    case "all-green-no-goal": {
      const recent7 = closedDays.slice(-7);
      const days: VisualDualDotDay[] = recent7.map((d) => ({
        label: formatShortDay(d.dateStr).split(" ")[1] || d.dateStr.slice(-2),
        routineDone: d.nonGoalCompletions > 0 || d.totalCompletions > 0,
        goalDone: d.goalCompletions > 0,
      }));
      const untouched = item.ratio?.value ?? recent7.filter((d) => d.goalCompletions === 0).length;
      return {
        headline: "Steady week, goal steps open",
        actionLine: "Link 1 routine to your goal",
        uncertaintyHint: 'Check "Counts toward goal"',
        metricBadge: `${untouched}d open`,
        diagram: {
          kind: "dual-dots",
          days,
          topLabel: "Everyday",
          bottomLabel: "Goal",
        },
      };
    }

    case "momentum": {
      const cmp = item.comparison;
      const prevPct = cmp ? Math.round(cmp.previousRate * 100) : 0;
      const recPct = cmp ? Math.round(cmp.recentRate * 100) : 0;
      const deltaPct = cmp ? Math.round(cmp.delta * 100) : 0;
      const isUp = deltaPct >= 0;
      return {
        headline: isUp ? "Goal pace is up" : "Goal pace eased off",
        actionLine: isUp
          ? "Keep this same daily size"
          : "Shrink today's main goal step",
        uncertaintyHint: "Compares recent vs earlier half",
        metricBadge: `${deltaPct >= 0 ? "+" : ""}${deltaPct}%`,
        diagram: {
          kind: "bars",
          rows: [
            {
              label: "Earlier",
              valuePct: prevPct,
              display: cmp ? `${cmp.previousCompleted}/${cmp.previousTotal} · ${prevPct}%` : `${prevPct}%`,
              accent: "muted",
            },
            {
              label: "Recent",
              valuePct: recPct,
              display: cmp ? `${cmp.recentCompleted}/${cmp.recentTotal} · ${recPct}%` : `${recPct}%`,
              accent: isUp ? "primary" : softTone,
            },
          ],
        },
      };
    }

    case "recurring-friction": {
      const recurMissed = item.ratio?.value ?? 0;
      const totalMissed = item.ratio?.total ?? Math.max(recurMissed, 4);
      const sharePct = pct(recurMissed, totalMissed);
      return {
        headline: isOverallStrong
          ? "Most skipped tasks are routines"
          : "Routines hold most open days",
        actionLine: "Drop 1 day from a busy routine",
        uncertaintyHint: "Paused days excluded",
        metricBadge: `${recurMissed} of ${totalMissed}`,
        diagram: {
          kind: "blocks",
          filled: recurMissed,
          total: totalMissed,
          fillTone: isOverallStrong ? "neutral" : "danger",
          leftLabel: isOverallStrong
            ? `Skipped routines (${sharePct}% of skips)`
            : "Routines in skipped tasks",
          rightLabel: `${recurMissed} of ${totalMissed}`,
        },
      };
    }

    case "goal-alignment": {
      const linked = resolved.filter((o) => o.linkedToGoal);
      const unlinked = resolved.filter((o) => !o.linkedToGoal);
      const linkedPct = pct(linked.filter((o) => o.outcome === "completed").length, linked.length);
      const unlinkedPct = pct(unlinked.filter((o) => o.outcome === "completed").length, unlinked.length);
      const linkedHarder = item.fingerprint === "goal-alignment:linked-harder" || linkedPct < unlinkedPct;
      return {
        headline: linkedHarder ? "Other tasks finish faster" : "Goal steps stay steady",
        actionLine: linkedHarder
          ? "Split goal steps into 30-min blocks"
          : "Keep linking work to your goal",
        uncertaintyHint: "Quick tasks check off faster",
        metricBadge: `${linkedPct}% vs ${unlinkedPct}%`,
        diagram: {
          kind: "bars",
          rows: [
            {
              label: "Goal tasks",
              valuePct: linkedPct,
              display: `${linkedPct}% done`,
              accent: linkedHarder ? softTone : "primary",
            },
            {
              label: "Other tasks",
              valuePct: unlinkedPct,
              display: `${unlinkedPct}% done`,
              accent: linkedHarder ? "primary" : "muted",
            },
          ],
        },
      };
    }

    case "routine-load-balance": {
      const activeRoutines = bundle.activeTodayOccurrences.filter((o) => o.role === "routine").length;
      const resolvedRoutines = resolved.filter((o) => o.role === "routine");
      const donePct = pct(
        resolvedRoutines.filter((o) => o.outcome === "completed").length,
        resolvedRoutines.length,
      );
      return {
        headline: `${activeRoutines} active routines · ${donePct}%`,
        actionLine: "Pause 1 extra routine",
        uncertaintyHint: "New routines need time",
        metricBadge: `${activeRoutines}/5 slots`,
        diagram: {
          kind: "blocks",
          filled: Math.min(5, Math.max(1, activeRoutines)),
          total: 5,
          fillTone: donePct >= 75 ? "primary" : softTone,
          leftLabel: "Active routine slots",
          rightLabel: `${activeRoutines} of 5 · ${donePct}%`,
        },
      };
    }

    case "recovery-after-miss": {
      const pctMatch = item.observation.match(/(\d+)%/);
      const repeatPct = pctMatch ? Number(pctMatch[1]) : 60;
      return {
        headline: "Skipped days sometimes pair up",
        actionLine: "Cut tomorrow's task in half after a skip",
        uncertaintyHint: "Paused days excluded",
        metricBadge: `${repeatPct}% pair up`,
        diagram: {
          kind: "chain",
          stepA: "1 quiet day",
          stepB: `${repeatPct}% quiet next`,
          caption: "Keep one smaller step ready",
          tone: softTone,
        },
      };
    }

    case "buffer-margin":
    case "trajectory-position": {
      const pace = bundle.pace;
      const rem = pace?.bufferDaysRemaining ?? 0;
      const tot = pace?.bufferDaysTotal ?? 1;
      const ext = pace?.horizonExtensionDays ?? 0;
      const displayTotal = Math.min(12, Math.max(1, tot));
      const displayFilled = Math.round((rem / Math.max(1, tot)) * displayTotal);
      return {
        headline: ext > 0 ? `Finish date moved +${ext}d` : `${rem} extra days left`,
        actionLine: "Finish 1 goal step today",
        uncertaintyHint: "Mark rest days as breaks",
        metricBadge: ext > 0 ? `+${ext}d shift` : `${rem}/${tot} left`,
        diagram: {
          kind: "blocks",
          filled: displayFilled,
          total: displayTotal,
          fillTone: rem === 0 ? "danger" : "primary",
          leftLabel: "Extra days remaining",
          rightLabel: `${rem} of ${tot}`,
        },
      };
    }

    case "early-baseline":
    default: {
      const activeToday = bundle.activeTodayOccurrences;
      const focusCount = activeToday.filter((o) => o.role === "focus").length;
      const routineCount = activeToday.filter((o) => o.role === "routine").length;
      const completed = resolved.filter((o) => o.outcome === "completed").length;
      const total = resolved.length;
      return {
        headline: completed === 0 ? "Ready for Day 1" : `${completed} of ${total} logged`,
        actionLine:
          completed === 0
            ? "Finish 1 small step today"
            : "Keep logging for a few more days",
        uncertaintyHint: "Needs 4–7 logged days",
        metricBadge: total > 0 ? `${completed}/${total}` : "Day 1",
        diagram: {
          kind: "starter",
          focusCount,
          routineCount,
          completed,
          total,
        },
      };
    }
  }
}

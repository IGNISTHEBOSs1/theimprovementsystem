import { type Quest, getQuestRole } from "@/types/quest";
import { type CompletionRow } from "@/lib/localVault";
import { deriveResolvedAt } from "@/lib/trajectory";
import { toServerLocalDate } from "@/lib/serverTime";

export interface DayActivity {
  dateStr: string;
  count: number;
  hasFocus: boolean;
}

export interface MatrixDayCell extends DayActivity {
  dayNumber: number;
  isToday: boolean;
  isFuture: boolean;
  label: string;
}

const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

function shiftDateKey(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return dateStr;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function getDateParts(dateStr: string): { year: number; month: number; day: number; weekday: number } | null {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (isNaN(dt.getTime())) return null;
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth(),
    day: dt.getUTCDate(),
    weekday: dt.getUTCDay(), // 0 = Sun .. 6 = Sat
  };
}

/**
 * Aggregates real completed commitments per local calendar day from both the
 * completions ledger (ignoring cancelled entries) and hydrated quest records,
 * deduplicated by (questId, dayKey) so nothing is ever double-counted.
 */
export function buildDailyActivityMap(
  quests: Quest[],
  completions: CompletionRow[],
  timezone: string,
): Map<string, DayActivity> {
  const safeQuests = Array.isArray(quests) ? quests.filter(Boolean) : [];
  const safeCompletions = Array.isArray(completions) ? completions.filter(Boolean) : [];

  const questRoleById = new Map<string, "focus" | "routine">();
  for (const q of safeQuests) {
    questRoleById.set(q.id, getQuestRole(q));
  }

  const seen = new Set<string>();
  const map = new Map<string, DayActivity>();

  const record = (questId: string, dayKey: string, isFocus: boolean) => {
    if (!dayKey) return;
    const dedupeKey = `${questId}::${dayKey}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    const prev = map.get(dayKey);
    if (prev) {
      prev.count += 1;
      prev.hasFocus = prev.hasFocus || isFocus;
    } else {
      map.set(dayKey, { dateStr: dayKey, count: 1, hasFocus: isFocus });
    }
  };

  for (const c of safeCompletions) {
    if (!c || c.cancelled_at || !c.quest_id || !c.day_key) continue;
    const isFocus = questRoleById.get(c.quest_id) === "focus";
    record(c.quest_id, c.day_key, isFocus);
  }

  for (const q of safeQuests) {
    if (!q.completed) continue;
    const resolved = deriveResolvedAt(q);
    let dayKey = "";
    try {
      dayKey = toServerLocalDate(new Date(resolved), timezone || "UTC").dateStr;
    } catch {
      dayKey = resolved.slice(0, 10);
    }
    record(q.id, dayKey, getQuestRole(q) === "focus");
  }

  return map;
}

/**
 * Returns a Mon–Sun aligned 28-day (4x7) dot calendar ending on the current
 * calendar week's Sunday. Future days in the current week are flagged as isFuture.
 */
export function buildActivityMatrix28(
  activityMap: Map<string, DayActivity>,
  todayStr: string,
): MatrixDayCell[] {
  const todayParts = getDateParts(todayStr);
  const mondayOffset = todayParts ? (todayParts.weekday + 6) % 7 : 0;
  const endOfCurrentWeek = shiftDateKey(todayStr, 6 - mondayOffset);
  const startOfGrid = shiftDateKey(endOfCurrentWeek, -27);

  const cells: MatrixDayCell[] = [];
  for (let i = 0; i < 28; i++) {
    const dateStr = shiftDateKey(startOfGrid, i);
    const parts = getDateParts(dateStr);
    const isFuture = dateStr > todayStr;
    const isToday = dateStr === todayStr;
    const activity = isFuture ? undefined : activityMap.get(dateStr);
    const count = activity?.count ?? 0;
    const formatted = parts ? `${MONTH_SHORT[parts.month]} ${parts.day}` : dateStr;
    const label = isFuture
      ? `${formatted} · Upcoming`
      : count === 0
        ? `${formatted} · No completions`
        : `${formatted} · ${count} ${count === 1 ? "task" : "tasks"} completed`;

    cells.push({
      dateStr,
      dayNumber: parts?.day ?? 0,
      isToday,
      isFuture,
      count,
      hasFocus: activity?.hasFocus ?? false,
      label,
    });
  }

  return cells;
}

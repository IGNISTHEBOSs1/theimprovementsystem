/**
 * Server-calendar-safe rescheduling presets and human date formatting.
 * Operates strictly on YYYY-MM-DD calendar strings and integer weekdays (0=Sun..6=Sat)
 * so client timezone offsets never leak into date calculations.
 */

const SHORT_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const SHORT_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

export interface ScheduleDayPreset {
  id: "today" | "tomorrow" | "weekend" | "next_monday" | "next_week";
  label: string;
  dateStr: string;
  hint: string;
}

export function addCalendarDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return dateStr;
  }
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function weekdayFromDateStr(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return 0;
  }
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function formatShortCalendarDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return dateStr;
  }
  const wd = SHORT_WEEKDAYS[weekdayFromDateStr(dateStr)] ?? "";
  const mo = SHORT_MONTHS[m - 1] ?? "";
  return `${wd}, ${mo} ${d}`;
}

export function formatScheduleDayHuman(
  dateStr?: string | null,
  baseToday?: string | null,
): string {
  if (!dateStr) return "Active today";
  if (baseToday && dateStr === baseToday) return "Active today";
  if (baseToday && dateStr === addCalendarDays(baseToday, 1)) {
    return `Tomorrow · ${formatShortCalendarDate(dateStr)}`;
  }
  return formatShortCalendarDate(dateStr);
}

/**
 * Builds intuitive, non-colliding reschedule presets:
 * Today · Tomorrow · This weekend · Next Monday · Next week (+7d).
 * Deduplicates automatically when two labels resolve to the same calendar day
 * (for example, on Monday "+7d" is both Next Monday and Next week).
 */
export function buildScheduleDayPresets(
  baseToday: string,
  todayWeekday?: number | null,
): ScheduleDayPreset[] {
  const weekday =
    typeof todayWeekday === "number" && todayWeekday >= 0 && todayWeekday <= 6
      ? todayWeekday
      : weekdayFromDateStr(baseToday);

  const tomorrowDate = addCalendarDays(baseToday, 1);

  // Upcoming Saturday (or Sunday when today is Friday so it does not match Tomorrow;
  // or next Saturday +7d when today is already Saturday).
  const weekendOffset =
    weekday === 5 ? 2 : weekday === 6 ? 7 : 6 - weekday;
  const weekendDate = addCalendarDays(baseToday, weekendOffset);
  const weekendLabel = weekday === 6 ? "Next weekend" : "This weekend";

  // Next Monday strictly after Tomorrow (so on Sunday, Monday is Tomorrow — offer Monday +8d).
  const mondayOffset = weekday === 0 ? 8 : (1 - weekday + 7) % 7 || 7;
  const nextMondayDate = addCalendarDays(baseToday, mondayOffset);

  const nextWeekDate = addCalendarDays(baseToday, 7);

  const candidates: ScheduleDayPreset[] = [
    {
      id: "today",
      label: "Today",
      dateStr: "",
      hint: "Active today",
    },
    {
      id: "tomorrow",
      label: "Tomorrow",
      dateStr: tomorrowDate,
      hint: formatShortCalendarDate(tomorrowDate),
    },
    {
      id: "weekend",
      label: weekendLabel,
      dateStr: weekendDate,
      hint: formatShortCalendarDate(weekendDate),
    },
    {
      id: "next_monday",
      label: "Next Monday",
      dateStr: nextMondayDate,
      hint: formatShortCalendarDate(nextMondayDate),
    },
    {
      id: "next_week",
      label: "Next week",
      dateStr: nextWeekDate,
      hint: formatShortCalendarDate(nextWeekDate),
    },
  ];

  const seenDates = new Set<string>();
  const result: ScheduleDayPreset[] = [];
  for (const item of candidates) {
    if (seenDates.has(item.dateStr)) continue;
    seenDates.add(item.dateStr);
    result.push(item);
  }
  return result;
}

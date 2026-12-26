/**
 * Tracks per-user acknowledgement of navigation indicator dots so dots only
 * light up for genuinely new signals and disappear once the user visits the
 * corresponding page.
 */

const MENTOR_SEEN_PREFIX = "kinetic:nav:seen-guide:";
const TASKS_SEEN_PREFIX = "kinetic:nav:seen-tasks:";

function readSeenKey(key: string): string | null {
  try {
    return typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeSeenKey(key: string, value: string): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or private-mode failures.
  }
}

export function buildGuideSignalKey(
  guidance: Array<{ id: string }>,
  insights: Array<{ id: string }>,
): string {
  const ids = new Set<string>();
  for (const g of guidance) {
    if (g?.id) ids.add(`g:${g.id}`);
  }
  for (const i of insights) {
    if (i?.id) ids.add(`i:${i.id}`);
  }
  if (ids.size === 0) return "";
  return Array.from(ids).sort().join("|");
}

export function buildTasksSignalKey(params: {
  loading: boolean;
  hasFocusToday: boolean;
  completedFocusToday: boolean;
  hasMissedToRecommit: boolean;
  todayStr: string | null;
}): string {
  if (params.loading || !params.todayStr) return "";
  if (params.hasFocusToday || params.completedFocusToday) return "";
  if (params.hasMissedToRecommit) return `recommit:${params.todayStr}`;
  return `focus-missing:${params.todayStr}`;
}

export function isGuideSignalUnseen(userId: string | undefined, signalKey: string): boolean {
  if (!signalKey) return false;
  return readSeenKey(`${MENTOR_SEEN_PREFIX}${userId ?? "anon"}`) !== signalKey;
}

export function markGuideSignalSeen(userId: string | undefined, signalKey: string): void {
  if (!signalKey) return;
  writeSeenKey(`${MENTOR_SEEN_PREFIX}${userId ?? "anon"}`, signalKey);
}

export function isTasksSignalUnseen(userId: string | undefined, signalKey: string): boolean {
  if (!signalKey) return false;
  return readSeenKey(`${TASKS_SEEN_PREFIX}${userId ?? "anon"}`) !== signalKey;
}

export function markTasksSignalSeen(userId: string | undefined, signalKey: string): void {
  if (!signalKey) return;
  writeSeenKey(`${TASKS_SEEN_PREFIX}${userId ?? "anon"}`, signalKey);
}

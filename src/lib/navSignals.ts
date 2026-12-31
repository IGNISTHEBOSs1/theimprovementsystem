/**
 * Tracks per-user acknowledgement of navigation indicator dots so dots only
 * light up for genuinely new signals and disappear once the user visits the
 * corresponding page.
 */

const MENTOR_SEEN_PREFIX = "kinetic:nav:seen-guide:";
const TASKS_SEEN_PREFIX = "kinetic:nav:seen-tasks:";

function resolveStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
    if (typeof globalThis !== "undefined" && globalThis.localStorage) return globalThis.localStorage;
    return null;
  } catch {
    return null;
  }
}

function readSeenKey(key: string): string | null {
  try {
    const store = resolveStorage();
    return store ? store.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeSeenKey(key: string, value: string): void {
  try {
    const store = resolveStorage();
    if (store) {
      store.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or private-mode failures.
  }
}

export interface GuideSignalItem {
  id: string;
  fingerprint?: string;
}

export interface GuideSignalKeyOptions {
  dismissedIds?: Set<string> | string[];
  dismissedFingerprints?: Set<string> | string[];
}

export function buildGuideSignalKey(
  guidance: Array<GuideSignalItem>,
  insights: Array<GuideSignalItem>,
  options?: GuideSignalKeyOptions,
): string {
  const dismissedIds = options?.dismissedIds
    ? options.dismissedIds instanceof Set
      ? options.dismissedIds
      : new Set(options.dismissedIds)
    : null;
  const dismissedFingerprints = options?.dismissedFingerprints
    ? options.dismissedFingerprints instanceof Set
      ? options.dismissedFingerprints
      : new Set(options.dismissedFingerprints)
    : null;

  const isSuppressed = (item: GuideSignalItem): boolean => {
    if (dismissedIds?.has(item.id)) return true;
    if (item.fingerprint && dismissedFingerprints?.has(item.fingerprint)) return true;
    return false;
  };

  const keys = new Set<string>();
  for (const g of guidance) {
    if (!g?.id || isSuppressed(g)) continue;
    keys.add(`g:${g.fingerprint || g.id}`);
  }
  for (const i of insights) {
    if (!i?.id || isSuppressed(i)) continue;
    keys.add(`i:${i.fingerprint || i.id}`);
  }
  if (keys.size === 0) return "";
  return Array.from(keys).sort().join("|");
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

export function clearNavSignals(userId?: string): void {
  try {
    const store = resolveStorage();
    if (!store) return;
    const uid = userId ?? "anon";
    store.removeItem(`${MENTOR_SEEN_PREFIX}${uid}`);
    store.removeItem(`${TASKS_SEEN_PREFIX}${uid}`);
  } catch {
    // Ignore storage errors
  }
}

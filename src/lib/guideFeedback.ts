import { addDaysToDateKey, isDateKey } from "@/lib/paceEngine";
import type { DateRange, GuideEvidenceBundle } from "@/lib/guideEvidence";

export type DismissReason = "not-a-pattern" | "already-know" | "busy-stretch";

export interface DismissedInsightRecord {
  insightId: string;
  fingerprint?: string;
  reason: DismissReason;
  dismissedAt: string;
}

export interface IgnoredStretchRecord extends DateRange {
  id: string;
  label: string;
  createdAt: string;
}

export interface GuideExperimentRecord {
  id: string;
  insightId: string;
  title: string;
  actionCopy: string;
  targetSeriesId?: string;
  targetRole?: "focus" | "routine";
  startDate: string;
  endDate: string;
  status: "active" | "kept" | "reverted";
  baselineRate: number | null;
  createdAt: string;
}

export interface GuideFeedbackState {
  dismissed: DismissedInsightRecord[];
  ignoredStretches: IgnoredStretchRecord[];
  experiments: GuideExperimentRecord[];
}

const GUIDE_FEEDBACK_PREFIX = "kinetic_guide_feedback_";
export const GUIDE_FEEDBACK_UPDATED_EVENT = "kinetic:guide-feedback-updated";
const MAX_DISMISSED = 40;
const MAX_STRETCHES = 20;
const MAX_EXPERIMENTS = 20;
const NOT_A_PATTERN_TTL_MS = 45 * 86_400_000;
const ALREADY_KNOW_TTL_MS = 14 * 86_400_000;

function notifyGuideFeedbackUpdated(userId?: string): void {
  try {
    if (
      typeof window !== "undefined" &&
      typeof window.dispatchEvent === "function" &&
      typeof CustomEvent === "function"
    ) {
      window.dispatchEvent(
        new CustomEvent(GUIDE_FEEDBACK_UPDATED_EVENT, { detail: { userId } }),
      );
    }
  } catch {
    // Ignore environments without CustomEvent dispatch support
  }
}

function emptyFeedbackState(): GuideFeedbackState {
  return {
    dismissed: [],
    ignoredStretches: [],
    experiments: [],
  };
}

function getStorageKey(userId?: string): string {
  return `${GUIDE_FEEDBACK_PREFIX}${userId || "anon"}`;
}

function resolveStorage(storage?: Storage): Storage | null {
  if (storage) return storage;
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
    if (typeof globalThis !== "undefined" && globalThis.localStorage) return globalThis.localStorage;
    return null;
  } catch {
    return null;
  }
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function readGuideFeedback(
  userId?: string,
  storage?: Storage,
): GuideFeedbackState {
  const store = resolveStorage(storage);
  if (!store) return emptyFeedbackState();
  try {
    const raw = store.getItem(getStorageKey(userId));
    if (!raw) return emptyFeedbackState();
    const parsed = JSON.parse(raw) as Partial<GuideFeedbackState>;
    return {
      dismissed: Array.isArray(parsed.dismissed)
        ? parsed.dismissed.filter((d) => Boolean(d && d.insightId))
        : [],
      ignoredStretches: Array.isArray(parsed.ignoredStretches)
        ? parsed.ignoredStretches.filter(
            (s) => Boolean(s && s.id && isDateKey(s.startDate) && isDateKey(s.endDate)),
          )
        : [],
      experiments: Array.isArray(parsed.experiments)
        ? parsed.experiments.filter((e) => Boolean(e && e.id && e.insightId))
        : [],
    };
  } catch {
    return emptyFeedbackState();
  }
}

function writeGuideFeedback(
  userId: string | undefined,
  state: GuideFeedbackState,
  storage?: Storage,
): GuideFeedbackState {
  const store = resolveStorage(storage);
  const trimmed: GuideFeedbackState = {
    dismissed: state.dismissed.slice(-MAX_DISMISSED),
    ignoredStretches: state.ignoredStretches.slice(-MAX_STRETCHES),
    experiments: state.experiments.slice(-MAX_EXPERIMENTS),
  };
  if (store) {
    try {
      store.setItem(getStorageKey(userId), JSON.stringify(trimmed));
      notifyGuideFeedbackUpdated(userId);
    } catch {
      // ignore quota / private-mode storage failures
    }
  }
  return trimmed;
}

export function dismissGuideInsight(
  userId: string | undefined,
  entry: {
    insightId: string;
    fingerprint?: string;
    reason?: DismissReason;
  },
  nowIso = new Date().toISOString(),
  storage?: Storage,
): GuideFeedbackState {
  const current = readGuideFeedback(userId, storage);
  const filtered = current.dismissed.filter((d) => d.insightId !== entry.insightId);
  const nextRecord: DismissedInsightRecord = {
    insightId: entry.insightId,
    fingerprint: entry.fingerprint,
    reason: entry.reason ?? "not-a-pattern",
    dismissedAt: nowIso,
  };
  return writeGuideFeedback(
    userId,
    { ...current, dismissed: [...filtered, nextRecord] },
    storage,
  );
}

export function restoreGuideInsight(
  userId: string | undefined,
  insightId: string,
  storage?: Storage,
): GuideFeedbackState {
  const current = readGuideFeedback(userId, storage);
  return writeGuideFeedback(
    userId,
    {
      ...current,
      dismissed: current.dismissed.filter((d) => d.insightId !== insightId),
    },
    storage,
  );
}

export function clearDismissedInsights(
  userId: string | undefined,
  storage?: Storage,
): GuideFeedbackState {
  const current = readGuideFeedback(userId, storage);
  return writeGuideFeedback(userId, { ...current, dismissed: [] }, storage);
}

export function addIgnoredStretch(
  userId: string | undefined,
  stretch: { startDate: string; endDate: string; label?: string },
  nowIso = new Date().toISOString(),
  storage?: Storage,
): GuideFeedbackState {
  const current = readGuideFeedback(userId, storage);
  const startDate = stretch.startDate <= stretch.endDate ? stretch.startDate : stretch.endDate;
  const endDate = stretch.startDate <= stretch.endDate ? stretch.endDate : stretch.startDate;
  const duplicate = current.ignoredStretches.some(
    (s) => s.startDate === startDate && s.endDate === endDate,
  );
  if (duplicate) return current;

  const nextRecord: IgnoredStretchRecord = {
    id: makeId("stretch"),
    startDate,
    endDate,
    label: stretch.label?.trim() || `${startDate} – ${endDate}`,
    createdAt: nowIso,
  };
  return writeGuideFeedback(
    userId,
    {
      ...current,
      ignoredStretches: [...current.ignoredStretches, nextRecord],
    },
    storage,
  );
}

export function removeIgnoredStretch(
  userId: string | undefined,
  stretchId: string,
  storage?: Storage,
): GuideFeedbackState {
  const current = readGuideFeedback(userId, storage);
  return writeGuideFeedback(
    userId,
    {
      ...current,
      ignoredStretches: current.ignoredStretches.filter((s) => s.id !== stretchId),
    },
    storage,
  );
}

export function startGuideExperiment(
  userId: string | undefined,
  exp: {
    insightId: string;
    title: string;
    actionCopy: string;
    targetSeriesId?: string;
    targetRole?: "focus" | "routine";
    startDate: string;
    durationDays?: number;
    baselineRate: number | null;
  },
  nowIso = new Date().toISOString(),
  storage?: Storage,
): GuideFeedbackState {
  const current = readGuideFeedback(userId, storage);
  const duration = Math.max(3, Math.min(14, Math.round(exp.durationDays ?? 7)));
  const endDate = isDateKey(exp.startDate)
    ? addDaysToDateKey(exp.startDate, duration)
    : exp.startDate;

  const inferredRole =
    exp.targetRole ??
    (exp.insightId === "focus-balance" || exp.insightId === "focus-routine-gap"
      ? "focus"
      : undefined);

  const remaining = current.experiments.filter(
    (e) => !(e.status === "active" && e.insightId === exp.insightId),
  );
  const nextExp: GuideExperimentRecord = {
    id: makeId("exp"),
    insightId: exp.insightId,
    title: exp.title,
    actionCopy: exp.actionCopy,
    targetSeriesId: exp.targetSeriesId,
    ...(inferredRole ? { targetRole: inferredRole } : {}),
    startDate: exp.startDate,
    endDate,
    status: "active",
    baselineRate: exp.baselineRate,
    createdAt: nowIso,
  };
  return writeGuideFeedback(
    userId,
    { ...current, experiments: [...remaining, nextExp] },
    storage,
  );
}

export function resolveGuideExperiment(
  userId: string | undefined,
  experimentId: string,
  status: "kept" | "reverted",
  storage?: Storage,
): GuideFeedbackState {
  const current = readGuideFeedback(userId, storage);
  return writeGuideFeedback(
    userId,
    {
      ...current,
      experiments: current.experiments.map((e) =>
        e.id === experimentId ? { ...e, status } : e,
      ),
    },
    storage,
  );
}

export function isInsightDismissed(
  feedback: GuideFeedbackState,
  insightId: string,
  fingerprint?: string,
  nowMs?: number,
): boolean {
  const record = feedback.dismissed.find((d) => d.insightId === insightId);
  if (!record) return false;
  if (typeof nowMs === "number" && Number.isFinite(nowMs)) {
    const dismissedAtMs = Date.parse(record.dismissedAt);
    if (Number.isFinite(dismissedAtMs)) {
      const ttl =
        record.reason === "already-know" ? ALREADY_KNOW_TTL_MS : NOT_A_PATTERN_TTL_MS;
      if (nowMs - dismissedAtMs > ttl) {
        return false;
      }
    }
  }
  if (record.reason === "already-know" && record.fingerprint && fingerprint) {
    return record.fingerprint === fingerprint;
  }
  return true;
}

export function getActiveDismissalFilters(
  feedback: GuideFeedbackState,
  nowMs?: number,
): { dismissedIds: Set<string>; dismissedFingerprints: Set<string> } {
  const dismissedIds = new Set<string>();
  const dismissedFingerprints = new Set<string>();
  for (const record of feedback.dismissed) {
    if (typeof nowMs === "number" && Number.isFinite(nowMs)) {
      const dismissedAtMs = Date.parse(record.dismissedAt);
      if (Number.isFinite(dismissedAtMs)) {
        const ttl =
          record.reason === "already-know" ? ALREADY_KNOW_TTL_MS : NOT_A_PATTERN_TTL_MS;
        if (nowMs - dismissedAtMs > ttl) continue;
      }
    }
    if (record.reason === "already-know" && record.fingerprint) {
      dismissedFingerprints.add(record.fingerprint);
    } else {
      dismissedIds.add(record.insightId);
    }
  }
  return { dismissedIds, dismissedFingerprints };
}

export function clearGuideFeedback(userId?: string, storage?: Storage): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.removeItem(getStorageKey(userId));
    notifyGuideFeedbackUpdated(userId);
  } catch {
    // ignore storage errors
  }
}

export interface EvaluatedGuideExperiment {
  experiment: GuideExperimentRecord;
  currentRate: number | null;
  completed: number;
  total: number;
  delta: number | null;
  isComplete: boolean;
}

export function evaluateGuideExperiments(
  feedback: GuideFeedbackState,
  bundle: GuideEvidenceBundle,
): EvaluatedGuideExperiment[] {
  return feedback.experiments.map((experiment) => {
    const targetRole =
      experiment.targetRole ??
      (experiment.insightId === "focus-balance" || experiment.insightId === "focus-routine-gap"
        ? "focus"
        : undefined);
    const windowOccs = bundle.resolvedOccurrences.filter((occ) => {
      if (occ.evidenceDay < experiment.startDate || occ.evidenceDay > experiment.endDate) {
        return false;
      }
      if (experiment.targetSeriesId && occ.seriesId !== experiment.targetSeriesId) {
        return false;
      }
      if (targetRole && occ.role !== targetRole) {
        return false;
      }
      return true;
    });
    const completed = windowOccs.filter((o) => o.outcome === "completed").length;
    const total = windowOccs.length;
    const currentRate = total > 0 ? completed / total : null;
    const delta =
      currentRate !== null && experiment.baselineRate !== null
        ? Number((currentRate - experiment.baselineRate).toFixed(2))
        : null;
    const isComplete = Boolean(bundle.todayStr && bundle.todayStr >= experiment.endDate);
    return {
      experiment,
      currentRate,
      completed,
      total,
      delta,
      isComplete,
    };
  });
}

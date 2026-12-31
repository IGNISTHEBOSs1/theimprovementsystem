import { Capacitor, registerPlugin } from "@capacitor/core";
import { getQuestRole, type Quest } from "@/types/quest";
import {
  deriveGoalPace,
  deriveGoalStats,
  deriveJourneyPaceDetails,
  resolveGoalHorizonDays,
  type PausePeriod,
} from "@/lib/trajectory";
import { deriveGoalCompletionEvents } from "@/lib/completionsSync";
import type { CompletionRow } from "@/lib/localVault";
import { loadSystemPreferences } from "@/lib/onboardingPreferences";
import { isQuestResolvedToday, occupiesActiveSlot } from "@/hooks/useDashboardData";
import { comparePriorityThenCreatedAt } from "@/lib/priority";
import { getEffectiveEntitlements, getSubscriptionState } from "@/services/monetizationService";

export interface WidgetTaskItem {
  id: string;
  title: string;
  role: "focus" | "routine";
  completed: boolean;
}

export interface WidgetSnapshotPayload {
  primaryGoal: string;
  elapsedDays: number;
  horizonDays: number;
  bufferDaysRemaining: number;
  paceStatus: string;
  paceRatio: number;
  completedAnchors: number;
  snapshotDate: string;
  items: WidgetTaskItem[];
  updatedAt: string;
}

export interface PendingWidgetCompletion {
  id: string;
  completedAt?: string;
  dayKey?: string;
}

interface KineticWidgetNativePlugin {
  syncSnapshot(options: WidgetSnapshotPayload): Promise<void>;
  getPendingCompletions(): Promise<{ ids?: string[]; events?: PendingWidgetCompletion[] }>;
  ackPendingCompletions(options: { ids: string[] }): Promise<void>;
  consumePendingCompletions(): Promise<{ ids?: string[]; events?: PendingWidgetCompletion[] }>;
  clearSnapshot(): Promise<void>;
}

const KineticWidgetNative = registerPlugin<KineticWidgetNativePlugin>("KineticWidget");

/**
 * Pure builder mapping canonical dashboard state into the compact native widget snapshot.
 * Strictly respects scheduledFor > todayStr and expiry rules via occupiesActiveSlot().
 * Includes today's 1 Primary Focus + up to 5 Supporting Routines (plus tasks completed today).
 */
export function buildWidgetSnapshot(params: {
  quests: Quest[];
  completions?: CompletionRow[];
  todayStr: string;
  nowMs?: number;
  timezone: string;
  primaryGoal?: string | null;
  startDate?: string | null;
  targetDate?: string | null;
  horizonDays?: number;
  pausePeriods?: PausePeriod[];
}): WidgetSnapshotPayload {
  const safeQuests = Array.isArray(params.quests) ? params.quests.filter(Boolean) : [];
  const tz = params.timezone || "UTC";

  const systemPrefs = loadSystemPreferences();
  const entitlements = getEffectiveEntitlements(getSubscriptionState());
  const horizonDays =
    typeof params.horizonDays === "number"
      ? params.horizonDays
      : resolveGoalHorizonDays({
          preferredHorizonDays: systemPrefs?.horizonDays,
          entitlementHorizonDays: entitlements.horizonDays,
          hasProAccess: entitlements.hasProAccess,
        });

  const resolvedNow =
    typeof params.nowMs === "number"
      ? params.nowMs
      : params.todayStr
        ? new Date(`${params.todayStr}T12:00:00Z`).getTime()
        : undefined;

  const completionEvents =
    params.completions !== undefined
      ? deriveGoalCompletionEvents(safeQuests, params.completions, params.primaryGoal)
      : undefined;

  const pace = deriveGoalPace(safeQuests, params.targetDate, resolvedNow, params.primaryGoal, {
    horizonDays,
    timezone: tz,
    startDate: params.startDate ?? systemPrefs?.goalStartDate ?? null,
    pausePeriods: params.pausePeriods,
    completionEvents,
  });
  const paceDetails = deriveJourneyPaceDetails(pace);
  const goalStats = deriveGoalStats(safeQuests, params.primaryGoal);

  const widgetPaceStatus =
    paceDetails.badgeLabel === "Goal Completed" || pace?.paceStatus === "complete"
      ? "completed"
      : paceDetails.status === "critical"
        ? "needs-adjustment"
        : paceDetails.status === "behind"
          ? "buffer-active"
          : paceDetails.status === "ahead" || paceDetails.status === "nominal"
            ? "on-track"
            : "establishing";

  // Match active slots + completions resolved today cleanly (never leaking future-rescheduled or expired tasks)
  const relevantToday = safeQuests
    .filter((q) => {
      if (q.completed && isQuestResolvedToday(q, params.todayStr, tz)) return true;
      return occupiesActiveSlot(q, params.todayStr, tz);
    })
    .sort(comparePriorityThenCreatedAt);

  const focusItem = relevantToday.find((q) => getQuestRole(q) === "focus");
  const routineItems = relevantToday.filter((q) => getQuestRole(q) === "routine").slice(0, 5);

  const items: WidgetTaskItem[] = [];
  if (focusItem) {
    items.push({
      id: focusItem.id,
      title: focusItem.title,
      role: "focus",
      completed: Boolean(focusItem.completed),
    });
  }
  for (const r of routineItems) {
    items.push({
      id: r.id,
      title: r.title,
      role: "routine",
      completed: Boolean(r.completed),
    });
  }

  return {
    primaryGoal: params.primaryGoal || focusItem?.title || "Kinetic Focus",
    elapsedDays: pace?.elapsedDays ?? 1,
    horizonDays: pace?.targetCycleQuests ?? horizonDays,
    bufferDaysRemaining:
      pace?.bufferDaysRemaining ?? Math.max(1, Math.round(horizonDays * 0.1)),
    paceStatus: widgetPaceStatus,
    paceRatio: pace?.paceRatio ?? 1.0,
    completedAnchors: pace?.completedGoalQuests ?? goalStats.completed,
    snapshotDate: params.todayStr,
    items,
    updatedAt: new Date().toISOString(),
  };
}

export async function syncWidgetSnapshot(payload: WidgetSnapshotPayload): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") return;
  try {
    await KineticWidgetNative.syncSnapshot(payload);
  } catch (err) {
    console.warn("[KineticWidget] syncSnapshot skipped:", err);
  }
}

export async function getPendingWidgetCompletionEvents(): Promise<PendingWidgetCompletion[]> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") return [];
  try {
    const res = await KineticWidgetNative.getPendingCompletions();
    if (Array.isArray(res?.events) && res.events.length > 0) {
      return res.events.filter(
        (evt): evt is PendingWidgetCompletion =>
          Boolean(evt && typeof evt.id === "string" && evt.id.length > 0),
      );
    }
    const ids = Array.isArray(res?.ids)
      ? res.ids.filter((id): id is string => typeof id === "string" && id.length > 0)
      : [];
    return ids.map((id) => ({ id }));
  } catch (err) {
    console.warn("[KineticWidget] getPendingCompletionEvents skipped:", err);
    return [];
  }
}

export async function getPendingWidgetCompletions(): Promise<string[]> {
  const events = await getPendingWidgetCompletionEvents();
  return events.map((e) => e.id);
}

export async function ackPendingWidgetCompletions(ids: string[]): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android" || ids.length === 0) return;
  try {
    await KineticWidgetNative.ackPendingCompletions({ ids });
  } catch (err) {
    console.warn("[KineticWidget] ackPendingCompletions skipped:", err);
  }
}

export async function consumePendingWidgetCompletions(): Promise<string[]> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") return [];
  try {
    const res = await KineticWidgetNative.consumePendingCompletions();
    return Array.isArray(res?.ids) ? res.ids.filter((id): id is string => typeof id === "string" && id.length > 0) : [];
  } catch (err) {
    console.warn("[KineticWidget] consumePendingCompletions skipped:", err);
    return [];
  }
}

export async function clearWidgetSnapshot(): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") return;
  try {
    await KineticWidgetNative.clearSnapshot();
  } catch (err) {
    console.warn("[KineticWidget] clearSnapshot skipped:", err);
  }
}

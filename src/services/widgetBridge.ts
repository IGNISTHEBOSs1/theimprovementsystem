import { Capacitor, registerPlugin } from "@capacitor/core";
import { getQuestRole, type Quest } from "@/types/quest";
import {
  deriveGoalPace,
  deriveGoalStats,
  deriveJourneyPaceDetails,
  resolveGoalHorizonDays,
} from "@/lib/trajectory";
import { loadSystemPreferences } from "@/lib/onboardingPreferences";
import { isQuestResolvedToday } from "@/hooks/useDashboardData";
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
  items: WidgetTaskItem[];
  updatedAt: string;
}

interface KineticWidgetNativePlugin {
  syncSnapshot(options: WidgetSnapshotPayload): Promise<void>;
  consumePendingCompletions(): Promise<{ ids?: string[] }>;
  clearSnapshot(): Promise<void>;
}

const KineticWidgetNative = registerPlugin<KineticWidgetNativePlugin>("KineticWidget");

/**
 * Pure builder mapping canonical dashboard state into the compact native widget snapshot.
 * Includes today's Primary Focus + up to 5 Supporting Routines (plus resolved-today tasks so checked rows stay visible).
 */
export function buildWidgetSnapshot(params: {
  quests: Quest[];
  todayStr: string;
  timezone: string;
  primaryGoal?: string | null;
  targetDate?: string | null;
}): WidgetSnapshotPayload {
  const safeQuests = Array.isArray(params.quests) ? params.quests.filter(Boolean) : [];
  const tz = params.timezone || "UTC";

  const systemPrefs = loadSystemPreferences();
  const entitlements = getEffectiveEntitlements(getSubscriptionState());
  const horizonDays = resolveGoalHorizonDays({
    preferredHorizonDays: systemPrefs?.horizonDays,
    entitlementHorizonDays: entitlements.horizonDays,
    hasProAccess: entitlements.hasProAccess,
  });

  const pace = deriveGoalPace(safeQuests, params.targetDate, undefined, params.primaryGoal, {
    horizonDays,
    timezone: tz,
  });
  const paceDetails = deriveJourneyPaceDetails(pace);
  const goalStats = deriveGoalStats(safeQuests, params.primaryGoal);

  const widgetPaceStatus =
    paceDetails.badgeLabel === "Goal Completed"
      ? "completed"
      : paceDetails.status === "critical"
        ? "needs-adjustment"
        : paceDetails.status === "behind"
          ? "buffer-active"
          : paceDetails.status === "ahead" || paceDetails.status === "nominal"
            ? "on-track"
            : "establishing";

  // Collect today's active or completed-today tasks (1 Focus + up to 5 Routines)
  const relevantToday = safeQuests.filter((q) => {
    const resolvedToday = isQuestResolvedToday(q, params.todayStr, tz);
    if (q.completed && resolvedToday) return true;
    if (!q.completed && !q.failed) {
      if (q.seriesId) return true;
      return !q.timeFrame || q.timeFrame === "Today";
    }
    return false;
  });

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

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useDashboardData } from '@/hooks/useDashboardData';
import { useAuth } from '@/hooks/useAuth';
import { readPendingCompletionsQueue } from '@/lib/localVault';
import { loadSystemPreferences, saveSystemPreferences } from '@/lib/onboardingPreferences';
import { resolveGoalDates, toLocalDateKey } from '@/lib/paceEngine';
import { resolveGoalHorizonDays } from '@/lib/trajectory';
import { getEffectiveEntitlements, getSubscriptionState } from '@/services/monetizationService';
import {
  ackPendingWidgetCompletions,
  buildWidgetSnapshot,
  getPendingWidgetCompletions,
  syncWidgetSnapshot,
} from '@/services/widgetBridge';

// Ensures exactly one live instance of the canonical dashboard state exists
// per render tree. Before this, AppLayout and Dashboard each called
// useDashboardData independently — two separate Supabase reads on load and
// two separate write paths on quest completion, including two independent
// useAchievements instances persisting to the same DB row. See
// KINETIC-INFRA-006.

type DashboardDataContextValue = ReturnType<typeof useDashboardData>;

const DashboardDataContext = createContext<DashboardDataContextValue | null>(null);

interface DashboardDataProviderProps {
  userId?: string;
  timezone?: string | null;
  children: ReactNode;
}

export function DashboardDataProvider({ userId, timezone, children }: DashboardDataProviderProps) {
  const value = useDashboardData(userId, timezone);
  const { profile, updateProfile } = useAuth();
  const flushingRef = useRef(false);
  const persistedMissingTargetRef = useRef<string | null>(null);
  const [flushSettled, setFlushSettled] = useState(false);
  const [prefRevision, setPrefRevision] = useState(0);

  useEffect(() => {
    const handlePrefsUpdated = () => setPrefRevision((rev) => rev + 1);
    window.addEventListener('kinetic:preferences-updated', handlePrefsUpdated);
    return () => window.removeEventListener('kinetic:preferences-updated', handlePrefsUpdated);
  }, []);

  const flushWidgetCompletions = useCallback(async (): Promise<boolean> => {
    if (!userId || value.loading || flushingRef.current) return false;
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
      setFlushSettled(true);
      return false;
    }

    flushingRef.current = true;
    try {
      const pendingIds = await getPendingWidgetCompletions();
      const quests = Array.isArray(value.state?.quests) ? value.state.quests : [];
      const openValidIds = pendingIds.filter((id) => {
        const target = quests.find((q) => q && q.id === id);
        return Boolean(target && !target.completed && !target.failed);
      });
      const alreadyResolvedIds = pendingIds.filter((id) => {
        const target = quests.find((q) => q && q.id === id);
        return Boolean(target && (target.completed || target.failed));
      });

      if (alreadyResolvedIds.length > 0) {
        await ackPendingWidgetCompletions(alreadyResolvedIds);
      }

      if (openValidIds.length > 0) {
        await value.completeQuests(openValidIds, { flushNow: true });
        // Acknowledge pending widget completions ONLY after server sync confirms queue is drained
        const remaining = await readPendingCompletionsQueue(userId);
        const syncedIds = openValidIds.filter(
          (id) => !remaining.some((evt) => evt.quest_id === id),
        );
        if (syncedIds.length > 0) {
          await ackPendingWidgetCompletions(syncedIds);
        }
        return true;
      }
      return false;
    } finally {
      flushingRef.current = false;
      setFlushSettled(true);
    }
  }, [userId, value]);

  // Apply any task completions tapped directly on the Android Home Screen Widget
  useEffect(() => {
    void flushWidgetCompletions();
  }, [flushWidgetCompletions]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
    let activeListener: { remove: () => Promise<void> } | null = null;
    void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void flushWidgetCompletions().then((didApply) => {
          if (!didApply) {
            return value.reload();
          }
          return undefined;
        });
      } else {
        void value.flushPendingWrites();
      }
    }).then((handle) => {
      activeListener = handle;
    });
    return () => {
      void activeListener?.remove();
    };
  }, [flushWidgetCompletions, value]);

  // Phase A Rule 1: If a goal exists without a persisted target date, compute
  // startDate + H once from creation/start anchor and persist it so deadlines
  // never drift from moving "now".
  useEffect(() => {
    if (!userId || value.loading || !value.todayStr || !profile?.primary_goal) return;
    if (profile.primary_goal_target_date) return;

    const persistKey = `${userId}:${profile.primary_goal}`;
    if (persistedMissingTargetRef.current === persistKey) return;
    persistedMissingTargetRef.current = persistKey;

    const tz = timezone || profile.timezone || 'UTC';
    const systemPrefs = loadSystemPreferences();
    const entitlements = getEffectiveEntitlements(getSubscriptionState());
    const horizonDays = resolveGoalHorizonDays({
      preferredHorizonDays: systemPrefs?.horizonDays,
      entitlementHorizonDays: entitlements.horizonDays,
      hasProAccess: entitlements.hasProAccess,
    });
    const fallbackStart =
      profile.primary_goal_start_date ||
      (profile.created_at ? toLocalDateKey(profile.created_at, tz) : value.todayStr);
    const resolved = resolveGoalDates({
      startDate: systemPrefs?.goalStartDate || fallbackStart,
      targetDate: systemPrefs?.goalTargetDate,
      horizonDays,
      fallbackStartDate: fallbackStart,
      timezone: tz,
    });

    saveSystemPreferences({
      goalStartDate: resolved.startKey,
      goalTargetDate: resolved.targetKey,
      horizonDays: resolved.horizonDays,
      bufferDays: Math.max(1, Math.round(resolved.horizonDays * 0.1)),
    });
    void updateProfile({
      primary_goal_start_date: resolved.startKey,
      primary_goal_target_date: resolved.targetKey,
    });
  }, [
    userId,
    value.loading,
    value.todayStr,
    profile?.primary_goal,
    profile?.primary_goal_start_date,
    profile?.primary_goal_target_date,
    profile?.created_at,
    profile?.timezone,
    timezone,
    updateProfile,
  ]);

  // Push latest canonical snapshot to Android Home Screen Widgets only after any pending flush completes
  useEffect(() => {
    if (!userId || value.loading || !value.todayStr || !flushSettled || flushingRef.current) return;
    const tz = timezone || profile?.timezone || 'UTC';
    const systemPrefs = loadSystemPreferences();
    const fallbackStart =
      profile?.primary_goal_start_date ||
      systemPrefs?.goalStartDate ||
      (profile?.created_at ? toLocalDateKey(profile.created_at, tz) : undefined);
    const snapshot = buildWidgetSnapshot({
      quests: value.state?.quests ?? [],
      completions: value.completions,
      todayStr: value.todayStr,
      nowMs: value.serverNowMs ?? undefined,
      timezone: tz,
      primaryGoal: profile?.primary_goal,
      startDate: fallbackStart ?? null,
      targetDate: profile?.primary_goal_target_date,
      pausePeriods: profile?.goal_pauses ?? undefined,
    });
    void syncWidgetSnapshot(snapshot);
  }, [
    userId,
    value.loading,
    value.todayStr,
    value.serverNowMs,
    value.state?.quests,
    value.completions,
    timezone,
    profile?.timezone,
    profile?.created_at,
    profile?.primary_goal,
    profile?.primary_goal_start_date,
    profile?.primary_goal_target_date,
    profile?.goal_pauses,
    prefRevision,
    flushSettled,
  ]);

  return (
    <DashboardDataContext.Provider value={value}>
      {children}
    </DashboardDataContext.Provider>
  );
}

export function useDashboardDataContext(): DashboardDataContextValue {
  const context = useContext(DashboardDataContext);
  if (!context) {
    throw new Error('useDashboardDataContext must be used within a DashboardDataProvider');
  }
  return context;
}

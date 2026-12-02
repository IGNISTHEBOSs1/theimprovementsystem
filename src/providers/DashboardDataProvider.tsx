import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useDashboardData } from '@/hooks/useDashboardData';
import { useAuth } from '@/hooks/useAuth';
import {
  buildWidgetSnapshot,
  consumePendingWidgetCompletions,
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
  const { profile } = useAuth();
  const flushingRef = useRef(false);
  const [prefRevision, setPrefRevision] = useState(0);

  useEffect(() => {
    const handlePrefsUpdated = () => setPrefRevision((rev) => rev + 1);
    window.addEventListener('kinetic:preferences-updated', handlePrefsUpdated);
    return () => window.removeEventListener('kinetic:preferences-updated', handlePrefsUpdated);
  }, []);

  const flushWidgetCompletions = useCallback(async () => {
    if (!userId || value.loading || flushingRef.current) return;
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;

    flushingRef.current = true;
    try {
      const pendingIds = await consumePendingWidgetCompletions();
      const validIds = pendingIds.filter((id) => {
        const target = (value.state?.quests ?? []).find((q) => q && q.id === id);
        return Boolean(target && !target.completed && !target.failed);
      });
      if (validIds.length > 0) {
        await value.completeQuests(validIds);
      }
    } finally {
      flushingRef.current = false;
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
        void flushWidgetCompletions().then(() => value.reload());
      }
    }).then((handle) => {
      activeListener = handle;
    });
    return () => {
      void activeListener?.remove();
    };
  }, [flushWidgetCompletions, value]);

  // Push latest canonical snapshot to Android Home Screen Widgets whenever state/profile changes
  useEffect(() => {
    if (!userId || value.loading || !value.todayStr) return;
    const snapshot = buildWidgetSnapshot({
      quests: value.state?.quests ?? [],
      todayStr: value.todayStr,
      timezone: timezone || profile?.timezone || 'UTC',
      primaryGoal: profile?.primary_goal,
      targetDate: profile?.primary_goal_target_date,
    });
    void syncWidgetSnapshot(snapshot);
  }, [
    userId,
    value.loading,
    value.todayStr,
    value.state?.quests,
    timezone,
    profile?.timezone,
    profile?.primary_goal,
    profile?.primary_goal_target_date,
    prefRevision,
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

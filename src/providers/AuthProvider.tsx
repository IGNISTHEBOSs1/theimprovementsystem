import { createContext, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { User } from '@supabase/supabase-js';
import { detectDeviceTimezone } from '@/lib/serverTime';
import { setupAuthDeepLinkListener } from '@/services/authDeepLinkService';
import { isCapacitorNative } from '@/services/otaUpdateService';
import { purgeAllAppStorage } from '@/lib/onboardingPreferences';
import { clearUserVaultCache } from '@/lib/localVault';
import { addDaysToDateKey, toLocalDateKey, type PausePeriod } from '@/lib/paceEngine';
import { clearWidgetSnapshot } from '@/services/widgetBridge';
import { syncServerEntitlements } from '@/services/monetizationService';
import {
  AuthRateLimitAction,
  checkServerAuthRateLimit,
  consumeClientAuthAttempt,
  recordExternalRateLimit,
  resetClientAuthRateLimit,
} from '@/lib/authRateLimit';

export interface Profile {
  id: string;
  user_id: string;
  username: string;
  // The account's single primary goal. Nullable — free text, not a referenced entity.
  primary_goal: string | null;
  // Date anchors (YYYY-MM-DD in user's stored timezone) and pause intervals stored server-side.
  primary_goal_start_date?: string | null;
  primary_goal_target_date: string | null;
  goal_pauses?: PausePeriod[] | null;
  // IANA timezone (e.g. 'Asia/Kolkata'), detected from the device once on
  // first authenticated use and stored server-side.
  timezone: string | null;
  has_completed_first_launch: boolean;
  created_at: string;
  updated_at: string;
}

interface AuthContextValue {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  profileLoading: boolean;
  profileError: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, username: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: Error | null }>;
  updateProfile: (updates: Partial<Pick<Profile, 'username' | 'primary_goal' | 'primary_goal_start_date' | 'primary_goal_target_date' | 'goal_pauses' | 'timezone'>>) => Promise<{ error: Error | null; profile: Profile | null }>;
  completeFirstLaunch: () => Promise<{ error: Error | null }>;
  resetGameProgress: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  fetchProfile: (userId: string, attempts?: number, delayMs?: number) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// Owns the single, application-wide auth lifecycle: exactly one
// getSession() call and exactly one onAuthStateChange() subscription for
// the lifetime of the app. Every component reads this via useAuth() below
// (a Context consumer) instead of starting its own lifecycle.
//
// Auth state and profile state are deliberately handled by two separate
// effects. The auth effect (getSession/onAuthStateChange) performs no
// database requests at all — it only ever calls supabase.auth methods.
// The profile effect watches `user` and performs the profiles query
// independently, after auth state has already settled. This matters
// because every PostgREST request (supabase.from(...)) indirectly calls
// supabase.auth.getSession() again internally (via _getAccessToken(), to
// attach the Authorization header) — source-verified in
// @supabase/supabase-js's fetchWithAuth/_getAccessToken. Calling
// fetchProfile() from inside the auth callback re-entered the same
// no-acquisition-timeout auth lock (_acquireLock(-1, ...)) while it could
// still be held by the in-flight getSession()/token-refresh call that
// triggered the callback in the first place. Splitting these into two
// effects means the profile fetch's internal getSession() call only ever
// starts after the first getSession() call has already fully resolved
// and released the lock, since `loading` (and therefore React rendering
// past it) only flips once the auth effect's own callback has returned —
// which no longer depends on the profile fetch completing.
export function AuthProvider({ children }: { children: ReactNode }) {
  const isDevPreview = import.meta.env.DEV && typeof window !== 'undefined' && (new URLSearchParams(window.location.search).has('dev_preview') || localStorage.getItem('tis_dev_mock') === 'true');

  const devMockUser: User = {
    id: 'dev-mock-user',
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: new Date().toISOString(),
  } as User;

  const devMockProfile: Profile = {
    id: 'dev-mock-profile',
    user_id: 'dev-mock-user',
    username: 'Alex',
    primary_goal: 'Build consistent daily discipline & master systems',
    primary_goal_start_date: '2026-01-01',
    primary_goal_target_date: '2026-04-01',
    goal_pauses: [],
    timezone: 'UTC',
    has_completed_first_launch: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };

  const [user, setUser] = useState<User | null>(isDevPreview ? devMockUser : null);
  const [profile, setProfile] = useState<Profile | null>(isDevPreview ? devMockProfile : null);
  const [loading, setLoading] = useState(!isDevPreview);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState(false);

  // Fetches the profile row, retrying briefly to cover the short window
  // between a successful signup and the DB trigger (handle_new_user)
  // committing the corresponding profiles row. Returns once a profile is
  // found or attempts are exhausted. Also usable directly as a manual
  // retry (e.g. from a profile-unavailable error state) since it owns its
  // own profileLoading/profileError bookkeeping.
  const fetchProfile = async (userId: string, attempts = 3, delayMs = 300) => {
    if (isDevPreview) return;
    setProfileLoading(true);
    for (let attempt = 0; attempt < attempts; attempt++) {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (lastFetchedUserId.current !== userId) return;
      if (!error && data) {
        setProfile(data as Profile);
        setProfileError(false);
        setProfileLoading(false);
        if ((data as Profile).timezone === null) {
          const detected = detectDeviceTimezone();
          void supabase
            .from('profiles')
            .update({ timezone: detected })
            .eq('user_id', userId)
            .then(({ error: tzError }) => {
              if (!tzError && lastFetchedUserId.current === userId) {
                setProfile((prev) => prev ? { ...prev, timezone: detected } : prev);
              }
            });
        }
        return;
      }
      if (attempt < attempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
    if (lastFetchedUserId.current !== userId) return;
    setProfileError(true);
    setProfileLoading(false);
  };

  // Auth-only effect. Performs zero database requests — only
  // supabase.auth.getSession() and supabase.auth.onAuthStateChange().
  useEffect(() => {
    if (isDevPreview) return;

    // Race getSession with a 3500ms fallback timeout. If offline or on a slow network,
    // never block initial app launch indefinitely. onAuthStateChange continues listening
    // and will seamlessly update user state if session verification resolves later.
    const sessionPromise = supabase.auth.getSession().then(async (res) => {
      if (res.error && /refresh[_ ]?token/i.test(res.error.message)) {
        await supabase.auth.signOut({ scope: "local" }).catch(() => {});
        return { data: { session: null }, error: null };
      }
      return res;
    }).catch(async (err) => {
      if (err instanceof Error && /refresh[_ ]?token/i.test(err.message)) {
        await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      }
      return { data: { session: null }, error: null };
    });

    const fallbackTimeout = new Promise<{ data: { session: null } }>((resolve) =>
      setTimeout(() => resolve({ data: { session: null } }), 3500)
    );

    Promise.race([sessionPromise, fallbackTimeout])
      .then((res) => {
        const session = res?.data?.session;
        if (session) {
          setUser(session.user);
        }
        setLoading(false);
      })
      .catch(() => {
        setUser(null);
        setLoading(false);
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
      if (event === 'SIGNED_OUT') {
        void clearWidgetSnapshot();
      }
    });

    // Native deep link listener for OAuth redirects (com.kinetic.app://auth/callback)
    let deepLinkCleanup: (() => void) | null = null;
    setupAuthDeepLinkListener().then((cleanup) => {
      deepLinkCleanup = cleanup;
    }).catch((err) => {
      console.warn("[AuthProvider] Could not register auth deep link listener:", err);
    });

    return () => {
      subscription.unsubscribe();
      if (deepLinkCleanup) deepLinkCleanup();
    };
  }, [isDevPreview]);

  // Dedicated profile effect, watching the authenticated user. Runs
  // independently of and after the auth effect above — the app can
  // render past the auth-loading gate while this continues in the
  // background. Not a database request inside onAuthStateChange; this is
  // a normal effect reacting to state React already committed.
  //
  // Guard: during session restoration, onAuthStateChange can fire more
  // than once for the same underlying user (e.g. INITIAL_SESSION, then
  // TOKEN_REFRESHED once a needed refresh completes — confirmed in
  // GoTrueClient's _notifyAllSubscribers/_callRefreshToken). Each of
  // those emits a session with a newly-parsed `user` object, so this
  // effect's [user] dependency (reference equality) would otherwise
  // re-fire and re-fetch the same profile redundantly. lastFetchedUserId
  // compares the stable user id, not object identity, so a duplicate
  // event for the same user is a no-op.
  const lastFetchedUserId = useRef<string | null>(null);

  useEffect(() => {
    if (!user) {
      lastFetchedUserId.current = null;
      setProfile(null);
      setProfileLoading(false);
      setProfileError(false);
      return;
    }

    if (lastFetchedUserId.current === user.id) {
      return;
    }
    lastFetchedUserId.current = user.id;

    void fetchProfile(user.id);
    void syncServerEntitlements(user.id);
  }, [user]);

  const runRateLimitedAuth = async (
    action: AuthRateLimitAction,
    email: string,
    executor: () => Promise<{ error: Error | null }>,
  ): Promise<{ error: Error | null }> => {
    const clientLimit = consumeClientAuthAttempt(action);
    if (!clientLimit.allowed) {
      return {
        error: new Error(`Too many attempts. Try again in ${clientLimit.retryAfterSeconds}s.`),
      };
    }

    const serverLimit = await checkServerAuthRateLimit(action, email);
    if (!serverLimit.allowed) {
      const retrySeconds = recordExternalRateLimit(action, serverLimit.retryAfterSeconds);
      return {
        error: new Error(`Too many attempts. Try again in ${retrySeconds}s.`),
      };
    }

    const result = await executor();
    if (!result.error && action === "signin") {
      resetClientAuthRateLimit("signin");
    } else if (result.error && /rate limit|too many requests|429/i.test(result.error.message)) {
      const retrySeconds = recordExternalRateLimit(action, 60);
      return {
        error: new Error(`Too many attempts. Try again in ${retrySeconds}s.`),
      };
    }
    return result;
  };

  const signIn = async (email: string, password: string) =>
    runRateLimitedAuth("signin", email, async () => {
      let { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error && /fetch|network|connect/i.test(error.message)) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        const retry = await supabase.auth.signInWithPassword({ email, password });
        error = retry.error;
      }
      return { error };
    });

  const signUp = async (email: string, password: string, username: string) =>
    runRateLimitedAuth("signup", email, async () => {
      let { error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { username } },
      });
      if (error && /fetch|network|connect/i.test(error.message)) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        const retry = await supabase.auth.signUp({
          email,
          password,
          options: { data: { username } },
        });
        error = retry.error;
      }
      return { error };
    });

  const signOut = async () => {
    if (isCapacitorNative()) {
      try {
        const { SocialLogin } = await import("@capgo/capacitor-social-login");
        await Promise.race([
          SocialLogin.logout({ provider: "google" }).catch(() => {}),
          new Promise((resolve) => setTimeout(resolve, 600)),
        ]);
      } catch {
        // Non-fatal if social login logout encounters an issue
      }
    }

    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.warn("[AuthProvider] Primary signOut error, falling back to local:", err);
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        // Ignore fallback error
      }
    }

    // Clear Supabase session keys from localStorage to prevent resurrection
    if (typeof window !== "undefined" && window.localStorage) {
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const key = localStorage.key(i);
          if (key && (key.startsWith("sb-") || key.includes("supabase.auth.token"))) {
            localStorage.removeItem(key);
          }
        }
      } catch (e) {
        console.warn("[AuthProvider] LocalStorage cleanup warning:", e);
      }
    }

    // Immediately clear React auth state and native widget snapshot
    void clearWidgetSnapshot();
    lastFetchedUserId.current = null;
    setUser(null);
    setProfile(null);
    setProfileLoading(false);
    setProfileError(false);
  };

  const resetPassword = async (email: string) =>
    runRateLimitedAuth("reset", email, async () => {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth`,
      });
      return { error };
    });

  const updateProfile = async (updates: Partial<Pick<Profile, 'username' | 'primary_goal' | 'primary_goal_start_date' | 'primary_goal_target_date' | 'goal_pauses' | 'timezone'>>) => {
    if (!user) return { error: new Error('Not authenticated'), profile: null };
    const nextUpdates = { ...updates };
    if (nextUpdates.primary_goal && !nextUpdates.primary_goal_start_date) {
      const tz = nextUpdates.timezone ?? profile?.timezone ?? 'UTC';
      const existingStart =
        profile?.primary_goal &&
        profile.primary_goal.trim().toLowerCase() === nextUpdates.primary_goal.trim().toLowerCase()
          ? profile.primary_goal_start_date
          : null;
      const startKey = existingStart || toLocalDateKey(new Date(), tz);
      nextUpdates.primary_goal_start_date = startKey;
      if (!nextUpdates.primary_goal_target_date && (!profile?.primary_goal_target_date || !existingStart)) {
        nextUpdates.primary_goal_target_date = addDaysToDateKey(startKey, 90);
      }
    }
    const { data, error } = await supabase
      .from('profiles')
      .update(nextUpdates as unknown as never)
      .eq('user_id', user.id)
      .select()
      .single();
    if (!error && data) setProfile(data as unknown as Profile);
    return { error, profile: !error && data ? (data as unknown as Profile) : null };
  };

  // Marks the first-launch experience's primary action as completed.
  // Deliberately separate from updateProfile (rather than widening its
  // allowed-fields union) — this is a one-way, one-purpose transition, not
  // a general profile edit.
  const completeFirstLaunch = async () => {
    if (!user) return { error: new Error('Not authenticated') };
    const { data, error } = await supabase
      .from('profiles')
      .update({ has_completed_first_launch: true })
      .eq('user_id', user.id)
      .select()
      .single();
    if (!error && data) setProfile(data as unknown as Profile);
    return { error };
  };

  // Founder Decision (Profile controls chunk): resets the account's Quest
  // state to empty. Previously wrote a set of columns (rank, habits,
  // system_messages, an RPG stats shape) that no longer correspond to
  // anything the app reads or writes — level/XP/credits/stats were
  // removed from live use in an earlier chunk, and rank/habits/
  // system_messages never existed in the current schema at all. That
  // write would either fail outright or silently write to dead columns,
  // meaning the one thing that actually matters — clearing `quests` —
  // was not reliably happening. Fixed to write only the live column.
  const resetGameProgress = async () => {
    if (!user) return;
    const { error } = await (supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{ error: Error | null }>)('apply_quest_mutation', { p_op: 'reset' });
    if (error) throw error;
    await clearUserVaultCache(user.id);
  };

  // Founder Decision (Profile controls chunk): previously signed the user
  // out without deleting anything — misleading if ever exposed as
  // "Delete account." Now actually deletes the two rows this app owns
  // and can delete under the user's own RLS policy (profiles, game_state)
  // before signing out.
  //
  // Known, disclosed limitation: this does NOT remove the underlying
  // Supabase Auth user (the `auth.users` row / login credentials).
  // Deleting an Auth user requires the Supabase Admin API with a
  // service-role key, which must run server-side (e.g. an edge
  // function) — it cannot be called from this public browser client
  // without exposing that key. Building that edge function is a new
  // piece of backend infrastructure, not a Profile-page implementation
  // detail, and isn't invented here without explicit authorization. The
  // person's data (goal, Quest history, evidence) is fully and actually
  // removed; their login credentials are not. This is stated plainly in
  // the UI copy, not hidden.
  // Founder Decision (Reliability chunk): root-cause fix for a silent
  // persistence failure. This function previously never checked either
  // delete's `error`, so a failed game_state/profiles delete (RLS
  // denial, network error, anything) was indistinguishable from success
  // — the caller's try/catch (Settings.tsx's handleDelete) could never
  // actually catch anything, so the UI always proceeded to sign the user
  // out and navigate away as if their data had been removed, even when
  // it hadn't. Now throws on either failure, before signOut, so the
  // existing try/catch does what it already looked like it did.
  const deleteAccount = async () => {
    if (!user) return;
    // Call the JWT-verified delete-account Edge Function to purge DB rows AND auth.users record
    const { data, error: fnError } = await supabase.functions.invoke('delete-account', {
      method: 'POST',
    });
    if (fnError || !data?.deleted) {
      // Fallback: delete user-owned table rows directly if edge invocation fails
      const { error: gameStateDeleteError } = await supabase.from('game_state').delete().eq('user_id', user.id);
      if (gameStateDeleteError) throw gameStateDeleteError;
      const { error: profileDeleteError } = await supabase.from('profiles').delete().eq('user_id', user.id);
      if (profileDeleteError) throw profileDeleteError;
    }

    // Clear all Kinetic, legacy, and Supabase keys from localStorage, sessionStorage, and Capacitor vault
    purgeAllAppStorage();
    await clearUserVaultCache(user.id);
    void clearWidgetSnapshot();

    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    lastFetchedUserId.current = null;
    setUser(null);
    setProfile(null);
    setProfileLoading(false);
    setProfileError(false);
  };

  const value: AuthContextValue = {
    user, profile, loading, profileLoading, profileError,
    signIn, signUp, signOut, resetPassword,
    updateProfile, completeFirstLaunch, resetGameProgress, deleteAccount, fetchProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Context consumer only — never starts a new auth lifecycle. Every
// existing call site (`import { useAuth } from '@/hooks/useAuth'`)
// continues to work unchanged; see src/hooks/useAuth.ts.
export function useAuthContext(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Calendar,
  Camera,
  Check,
  ChevronRight,
  Clock,
  History,
  LogOut,
  Pencil,
  Settings as SettingsIcon,
  ShieldCheck,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IdentityAvatar } from "@/components/system-bar/IdentityAvatar";
import { ProfilePhotoDialog } from "@/components/profile/ProfilePhotoDialog";
import { GoalDatePicker } from "@/components/profile/GoalDatePicker";
import { useAuth } from "@/hooks/useAuth";
import { useLocalProfilePhoto } from "@/lib/localProfilePhoto";
import { useDashboardDataContext } from "@/providers/DashboardDataProvider";
import { useSoundEffects } from "@/hooks/useSoundEffects";
import {
  deriveFollowThroughRate,
  deriveFollowThroughStats,
  deriveGoalPace,
  deriveGoalStats,
  isLinkedToActiveGoal,
  resolveGoalDates,
  resolveGoalHorizonDays,
  toLocalDateKey,
} from "@/lib/trajectory";
import { deriveGoalCompletionEvents } from "@/lib/completionsSync";
import { loadSystemPreferences, saveSystemPreferences } from "@/lib/onboardingPreferences";
import { getEffectiveEntitlements, getSubscriptionState } from "@/services/monetizationService";

export default function Profile() {
  const navigate = useNavigate();
  const { user, profile, updateProfile, signOut } = useAuth();
  const { state, todayStr, serverNowMs, completions } = useDashboardDataContext();
  const { playTap, playSuccess, playError, playButtonPress } = useSoundEffects();
  const localPhotoUrl = useLocalProfilePhoto(user?.id);

  const [photoDialogOpen, setPhotoDialogOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goal, setGoal] = useState(profile?.primary_goal ?? "");
  const [targetDate, setTargetDate] = useState(profile?.primary_goal_target_date ?? "");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [goalRenameWarning, setGoalRenameWarning] = useState<number | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setGoal(profile?.primary_goal ?? "");
    setTargetDate(profile?.primary_goal_target_date ?? "");
  }, [profile?.primary_goal, profile?.primary_goal_target_date]);

  const startEditing = () => {
    playTap();
    setGoal(profile?.primary_goal ?? "");
    setTargetDate(profile?.primary_goal_target_date ?? "");
    setSaveError(false);
    setSaveSuccess(false);
    setEditingGoal(true);
  };

  const cancelEditing = () => {
    playTap();
    setGoal(profile?.primary_goal ?? "");
    setTargetDate(profile?.primary_goal_target_date ?? "");
    setSaveError(false);
    setGoalRenameWarning(null);
    setEditingGoal(false);
  };

  const safeQuests = Array.isArray(state?.quests) ? state.quests.filter(Boolean) : [];

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSaveError(false);
    setSaveSuccess(false);

    const trimmedGoal = goal.trim();
    const trimmedDate = targetDate.trim();
    const existingGoal = profile?.primary_goal ?? "";
    const isRename =
      trimmedGoal.length > 0 &&
      existingGoal.length > 0 &&
      trimmedGoal.toLowerCase() !== existingGoal.toLowerCase();

    if (isRename && goalRenameWarning === null) {
      const detachedCount = safeQuests.filter((q) =>
        isLinkedToActiveGoal(q, existingGoal),
      ).length;
      if (detachedCount > 0) {
        setGoalRenameWarning(detachedCount);
        return;
      }
    }

    const systemPrefs = loadSystemPreferences();
    const entitlements = getEffectiveEntitlements(getSubscriptionState());
    const tz = profile?.timezone || "UTC";
    const startKey =
      profile?.primary_goal_start_date ||
      systemPrefs?.goalStartDate ||
      (profile?.created_at ? toLocalDateKey(profile.created_at, tz) : todayStr) ||
      toLocalDateKey(new Date(), tz);
    const resolvedDates = resolveGoalDates({
      startDate: startKey,
      targetDate: trimmedDate || null,
      horizonDays: entitlements.horizonDays,
      fallbackStartDate: startKey,
      timezone: tz,
    });
    const effectiveTargetDate = trimmedDate || resolvedDates.targetKey;

    setGoalRenameWarning(null);
    setSaving(true);

    const { error, profile: saved } = await updateProfile({
      primary_goal: trimmedGoal || null,
      primary_goal_start_date: resolvedDates.startKey,
      primary_goal_target_date: effectiveTargetDate,
    });
    setSaving(false);
    if (error || !saved) {
      setGoal(profile?.primary_goal ?? "");
      setTargetDate(profile?.primary_goal_target_date ?? "");
      setSaveError(true);
      playError();
      return;
    }

    const chosenDays = Math.min(365, Math.max(1, resolvedDates.horizonDays));
    saveSystemPreferences({
      goalStartDate: resolvedDates.startKey,
      goalTargetDate: effectiveTargetDate,
      horizonDays: chosenDays,
      bufferDays: Math.max(1, Math.round(chosenDays * 0.1)),
    });

    setGoal(saved.primary_goal ?? "");
    setTargetDate(saved.primary_goal_target_date ?? "");
    setSaveSuccess(true);
    playSuccess();
    setEditingGoal(false);
  };

  const handleSignOut = async () => {
    try {
      setSigningOut(true);
      playButtonPress();
      await signOut();
    } catch (err) {
      console.error("[Profile] Sign out error:", err);
    } finally {
      setSigningOut(false);
      navigate("/auth", { replace: true });
    }
  };

  const systemPrefs = loadSystemPreferences();
  const tz = profile?.timezone || "UTC";
  const entitlements = getEffectiveEntitlements(getSubscriptionState());
  const activeHorizonDays = resolveGoalHorizonDays({
    preferredHorizonDays: systemPrefs?.horizonDays,
    entitlementHorizonDays: entitlements.horizonDays,
    hasProAccess: entitlements.hasProAccess,
  });
  const goalStartDate =
    profile?.primary_goal_start_date ||
    systemPrefs?.goalStartDate ||
    (profile?.created_at ? toLocalDateKey(profile.created_at, tz) : todayStr) ||
    null;
  const completionEvents = deriveGoalCompletionEvents(safeQuests, completions, profile?.primary_goal);

  const followThrough = deriveFollowThroughStats(safeQuests);
  const overallFollowThroughRate = deriveFollowThroughRate(safeQuests);
  const goalStats = deriveGoalStats(safeQuests, profile?.primary_goal);
  const goalCompletionRate =
    goalStats.linked > 0 ? Math.round((goalStats.completed / goalStats.linked) * 100) : 0;

  const profilePace = profile?.primary_goal
    ? deriveGoalPace(
        safeQuests,
        profile.primary_goal_target_date ?? null,
        serverNowMs ?? undefined,
        profile.primary_goal,
        {
          horizonDays: activeHorizonDays,
          timezone: tz,
          startDate: goalStartDate,
          pausePeriods: profile?.goal_pauses ?? undefined,
          completionEvents,
        },
      )
    : null;
  const daysRemaining = profilePace?.daysRemaining ?? null;
  const targetTotalDays = profilePace?.targetCycleQuests ?? activeHorizonDays;
  const goalProgressPct = Math.min(
    100,
    Math.round((goalStats.completed / Math.max(1, targetTotalDays)) * 100),
  );
  const effectiveTodayKey = todayStr || toLocalDateKey(new Date(), tz);

  return (
    <div className="max-w-3xl mx-auto w-full px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8 space-y-8">
      {/* ── 1. Identity with on-device profile photo picker ── */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={() => {
              playTap();
              setPhotoDialogOpen(true);
            }}
            aria-label="Change profile photo"
            title="Change profile photo"
            className="relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] transition-transform cursor-pointer group"
          >
            <IdentityAvatar
              username={profile?.username ?? ""}
              avatarUrl={localPhotoUrl}
              className="size-16 text-[16px] font-semibold border border-border"
            />
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -right-0.5 size-6 rounded-full bg-card border border-border flex items-center justify-center text-foreground group-hover:bg-muted transition-colors"
            >
              <Camera className="size-3.5" />
            </span>
          </button>
          <h1 className="truncate text-page-title font-bold text-foreground">
            {profile?.username || "Member"}
          </h1>
        </div>

        <Link
          to="/profile/settings"
          aria-label="Settings"
          title="Settings"
          className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors active:scale-[0.98] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <SettingsIcon className="size-5" aria-hidden="true" />
        </Link>
      </header>

      {/* ── 2. Prominent Goal Card + Custom Kinetic Calendar ── */}
      <section className="space-y-3" aria-labelledby="profile-goal-heading">
        <h2
          id="profile-goal-heading"
          className="text-centered-title font-semibold text-foreground"
        >
          Goal
        </h2>

        <div className="rounded-[20px] border border-border bg-card p-5 sm:p-6">
          {!editingGoal ? (
            profile?.primary_goal ? (
              <div className="space-y-5">
                <div className="space-y-2.5">
                  <p className="text-[22px] sm:text-[24px] font-bold tracking-tight text-foreground leading-snug break-words">
                    {profile.primary_goal}
                  </p>

                  {profile.primary_goal_target_date && (
                    <div className="inline-flex items-center gap-2 text-primary-desc font-mono text-muted-foreground tabular-nums">
                      <Calendar className="size-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {new Date(
                          profile.primary_goal_target_date.includes("T")
                            ? profile.primary_goal_target_date
                            : `${profile.primary_goal_target_date}T12:00:00`,
                        ).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                        {daysRemaining !== null
                          ? ` · ${daysRemaining === 0 ? "Today" : `${daysRemaining} days left`}`
                          : ""}
                      </span>
                    </div>
                  )}
                </div>

                {/* Clear goal progress bar */}
                <div className="space-y-2">
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-300"
                      style={{ width: `${goalProgressPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-tertiary font-mono text-muted-foreground tabular-nums">
                    <span>
                      {goalStats.completed} of {targetTotalDays} done
                    </span>
                    <span>{goalProgressPct}%</span>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  onClick={startEditing}
                  className="w-full min-h-[48px] rounded-[12px] text-cta font-semibold gap-2 border-border hover:bg-muted"
                >
                  <Pencil className="size-4 shrink-0" aria-hidden="true" />
                  <span>Edit goal</span>
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-primary-body text-muted-foreground">
                  No goal set yet.
                </p>
                <Button
                  type="button"
                  className="w-full rounded-[12px] min-h-[48px] px-5 bg-primary hover:bg-primary-hover text-primary-foreground text-cta font-semibold gap-2"
                  onClick={startEditing}
                >
                  <Target className="size-4 shrink-0" aria-hidden="true" />
                  <span>Set goal</span>
                </Button>
              </div>
            )
          ) : (
            <form
              onSubmit={handleSubmit}
              className="space-y-5"
              onKeyDown={(e) => {
                if (e.key === "Escape" && !saving) {
                  e.preventDefault();
                  cancelEditing();
                }
              }}
            >
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="goal-input"
                    className="text-[13px] font-medium text-foreground block mb-2"
                  >
                    Goal name
                  </label>
                  <Input
                    id="goal-input"
                    name="goal"
                    autoComplete="off"
                    value={goal}
                    onChange={(event) => {
                      setGoal(event.target.value);
                      if (goalRenameWarning !== null) setGoalRenameWarning(null);
                    }}
                    placeholder="e.g. Run a 5K"
                    aria-label="Primary goal"
                    disabled={saving}
                    autoFocus
                    className="min-h-11 rounded-[12px]"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[13px] font-medium text-foreground">
                      Target date
                    </span>
                    {targetDate && (
                      <span className="text-[12px] font-mono text-muted-foreground tabular-nums">
                        {new Date(`${targetDate}T12:00:00`).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                    )}
                  </div>

                  <GoalDatePicker
                    value={targetDate || effectiveTodayKey}
                    todayStr={effectiveTodayKey}
                    onChange={setTargetDate}
                    disabled={saving}
                  />
                </div>
              </div>

              {goalRenameWarning !== null && goalRenameWarning > 0 && (
                <div
                  className="rounded-[12px] border border-destructive/40 bg-destructive/10 px-4 py-3 text-[13px] text-destructive"
                  role="alert"
                >
                  <span className="font-semibold">Heads up:</span> Renaming will unlink{" "}
                  <span className="font-mono font-semibold tabular-nums">{goalRenameWarning}</span>{" "}
                  {goalRenameWarning === 1 ? "task" : "tasks"} from your pace chart. Press Save again to confirm.
                </div>
              )}

              <div className="flex gap-3 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[48px] rounded-[12px] px-5 text-[14px] font-medium"
                  onClick={cancelEditing}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  loading={saving}
                  className="flex-1 min-h-[48px] rounded-[12px] px-6 text-[14px] font-semibold gap-1.5 bg-primary hover:bg-primary-hover text-primary-foreground"
                  disabled={saving}
                >
                  {!saving && <Check className="size-4 shrink-0" aria-hidden="true" />}
                  <span>{saving ? "Saving…" : goalRenameWarning !== null ? "Confirm rename" : "Save changes"}</span>
                </Button>
              </div>
            </form>
          )}

          {saveError && (
            <p className="mt-4 flex items-center gap-2 text-[13px] font-medium text-destructive" role="alert">
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              <span>Could not update goal. Try again.</span>
            </p>
          )}
          {saveSuccess && !saveError && !editingGoal && (
            <p className="mt-4 text-[13px] text-kinetic-ink font-medium" role="status">
              Goal saved.
            </p>
          )}
        </div>
      </section>

      {/* ── 3. Progress Snapshot (plain wording) ── */}
      <section className="space-y-4" aria-labelledby="profile-progress-heading">
        <h2
          id="profile-progress-heading"
          className="text-[18px] font-semibold tracking-tight text-foreground"
        >
          Progress
        </h2>

        <div className="grid grid-cols-2 divide-x divide-border border-y border-border py-5">
          <div className="pr-5 space-y-1">
            <span className="text-[13px] font-medium text-muted-foreground block">
              Completion rate
            </span>
            <span className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-foreground block">
              {overallFollowThroughRate !== null ? `${overallFollowThroughRate}%` : "—"}
            </span>
            <span className="text-[12px] font-mono text-muted-foreground tabular-nums block">
              {followThrough.completed} of {followThrough.total}
            </span>
          </div>

          <div className="pl-5 space-y-1">
            <span className="text-[13px] font-medium text-muted-foreground block">
              Goal days done
            </span>
            <span className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-foreground block">
              {goalStats.completed}
            </span>
            {goalStats.linked > 0 && (
              <span className="text-[12px] font-mono text-muted-foreground tabular-nums block">
                {goalCompletionRate}% linked
              </span>
            )}
          </div>
        </div>
      </section>

      {/* ── 4. Account Shortcuts (grouped clean hairline rows) ── */}
      <section className="space-y-3" aria-labelledby="profile-account-heading">
        <h2
          id="profile-account-heading"
          className="text-[18px] font-semibold tracking-tight text-foreground"
        >
          Account
        </h2>

        <div className="rounded-[20px] border border-border bg-card divide-y divide-border overflow-hidden">
          <Link
            to="/profile/history"
            className="min-h-[60px] px-5 py-3 flex items-center justify-between gap-4 hover:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <span className="flex items-center gap-3 min-w-0">
              <History className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
              <span className="text-[15px] font-medium text-foreground">History</span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
          </Link>

          <Link
            to="/subscription"
            className="min-h-[60px] px-5 py-3 flex items-center justify-between gap-4 hover:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <span className="flex items-center gap-3 min-w-0">
              <ShieldCheck className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
              <span className="text-[15px] font-medium text-foreground">Plan</span>
            </span>
            <span className="flex items-center gap-2 shrink-0">
              <span className="text-[13px] text-muted-foreground">Early access</span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
            </span>
          </Link>

          <Link
            to="/profile/settings"
            className="min-h-[60px] px-5 py-3 flex items-center justify-between gap-4 hover:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <span className="flex items-center gap-3 min-w-0">
              <SettingsIcon className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
              <span className="text-[15px] font-medium text-foreground">Settings</span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
          </Link>

          <Link
            to="/profile/settings"
            className="min-h-[60px] px-5 py-3 flex items-center justify-between gap-4 hover:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <span className="flex items-center gap-3 min-w-0">
              <Clock className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
              <span className="text-[15px] font-medium text-foreground">Timezone</span>
            </span>
            <span className="flex items-center gap-2 min-w-0">
              <span className="text-[13px] font-mono text-muted-foreground truncate">
                {tz}
              </span>
              <ChevronRight className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
            </span>
          </Link>
        </div>
      </section>

      {/* ── 5. Sign Out (dignified bottom action) ── */}
      <div className="pt-2 space-y-2.5">
        <Button
          type="button"
          variant="outline"
          loading={signingOut}
          disabled={signingOut}
          onClick={() => void handleSignOut()}
          className="w-full sm:w-auto min-h-[48px] px-6 rounded-[12px] gap-2 text-[14px] font-medium border-border text-foreground hover:bg-muted"
        >
          {!signingOut && <LogOut className="size-4" aria-hidden="true" />}
          <span>{signingOut ? "Signing out…" : "Sign out"}</span>
        </Button>
      </div>

      <ProfilePhotoDialog
        open={photoDialogOpen}
        onOpenChange={setPhotoDialogOpen}
        userId={user?.id}
        currentPhotoUrl={localPhotoUrl}
      />
    </div>
  );
}

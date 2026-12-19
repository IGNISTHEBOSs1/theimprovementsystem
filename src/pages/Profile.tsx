import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Pencil,
  Settings as SettingsIcon,
  Target,
  CheckCircle2,
  History,
  ChevronRight,
  Calendar,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IdentityAvatar } from "@/components/system-bar/IdentityAvatar";
import { useAuth } from "@/hooks/useAuth";
import { useDashboardDataContext } from "@/providers/DashboardDataProvider";
import { useSoundEffects } from "@/hooks/useSoundEffects";
import {
  addDaysToDateKey,
  deriveFollowThroughStats,
  deriveFollowThroughRate,
  deriveGoalStats,
  deriveGoalPace,
  isLinkedToActiveGoal,
  resolveGoalDates,
  resolveGoalHorizonDays,
  toLocalDateKey,
} from "@/lib/trajectory";
import { deriveGoalCompletionEvents } from "@/lib/completionsSync";
import { loadSystemPreferences, saveSystemPreferences } from "@/lib/onboardingPreferences";
import { getEffectiveEntitlements, getSubscriptionState } from "@/services/monetizationService";

export default function Profile() {
  const { profile, updateProfile } = useAuth();
  const { state, todayStr, serverNowMs, completions } = useDashboardDataContext();
  const { playTap, playSuccess, playError } = useSoundEffects();
  const [editingGoal, setEditingGoal] = useState(false);
  const [goal, setGoal] = useState(profile?.primary_goal ?? "");
  const [targetDate, setTargetDate] = useState(profile?.primary_goal_target_date ?? "");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  // Fix 5: count of quests that would be detached on a goal rename — drives warning
  const [goalRenameWarning, setGoalRenameWarning] = useState<number | null>(null);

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

    // Fix 5: Before saving a rename, count linked quests that will be silently
    // detached from trajectory. First submit shows the warning; second confirms.
    if (isRename && goalRenameWarning === null) {
      const detachedCount = safeQuests.filter(
        (q) => isLinkedToActiveGoal(q, existingGoal)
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

  const setDaysFromToday = (days: number) => {
    const tz = profile?.timezone || "UTC";
    const baseIso = todayStr || toLocalDateKey(new Date(), tz);
    setTargetDate(addDaysToDateKey(baseIso, days));
    playTap();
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
    goalStats.linked > 0
      ? Math.round((goalStats.completed / goalStats.linked) * 100)
      : 0;

  // Fix 9: Single source of truth via deriveGoalPace with active horizon + timezone.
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
        }
      )
    : null;
  const daysRemaining = profilePace?.daysRemaining ?? null;

  return (
    <div className="w-full px-5 sm:px-6 lg:px-8 pt-2 pb-4 sm:py-6 space-y-7">
      {/* ── 1. Identity Header (UNBOXED DIRECTLY ON CANVAS) ── */}
      <section
        aria-label="Your Profile"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-border/50"
      >
        <div className="flex items-center gap-4">
          <div className="relative">
            <IdentityAvatar
              username={profile?.username ?? ""}
              className="size-14 text-[15px] font-semibold border-2 border-border"
            />
            <span
              className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full bg-kinetic border-2 border-background"
              title="Active"
              aria-label="Active"
            />
          </div>

          <div className="min-w-0">
            <h1 className="truncate text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              {profile?.username || "Member"}
            </h1>
            <p className="text-[13px] text-muted-foreground mt-1 flex flex-wrap items-center gap-2">
              <span>Timezone: {profile?.timezone || "UTC"}</span>
              <span className="text-muted-foreground/40 font-mono">/</span>
              <span className="text-kinetic-ink font-medium">Trajectory Active</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            asChild
            className="min-h-[44px] rounded-full gap-2 border-border/80 hover:bg-muted/50 px-4 text-[13px] font-semibold active:scale-[0.98]"
          >
            <Link to="/subscription">
              <ShieldCheck className="size-3.5 text-kinetic-ink" aria-hidden="true" />
              <span>Subscription</span>
            </Link>
          </Button>
          <Button
            variant="outline"
            size="sm"
            asChild
            className="min-h-[44px] rounded-full gap-2 border-border/80 hover:bg-muted/50 px-4 text-[13px] font-semibold active:scale-[0.98]"
          >
            <Link to="/profile/settings">
              <SettingsIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span>Settings</span>
            </Link>
          </Button>
        </div>
      </section>

      {/* ── 2. The North Star Mission Spotlight (SINGLE HERO SCULPTURAL SURFACE) ── */}
      <section
        className="glass-hero milled-slab rounded-[20px] border border-border/75 bg-card p-6 sm:p-7 shadow-card relative overflow-hidden"
        aria-labelledby="primary-goal-heading"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1 flex items-center gap-2">
            <Target className="size-4 text-kinetic-ink shrink-0" aria-hidden="true" />
            <span
              id="primary-goal-heading"
              className="text-xs font-mono font-medium text-muted-foreground block truncate"
            >
              Primary Goal / North Star
            </span>
          </div>

          {profile?.primary_goal && !editingGoal && (
            <div className="shrink-0 whitespace-nowrap text-[13px] flex items-center gap-2">
              <Link
                to="/journey"
                className="font-semibold text-kinetic-ink hover:underline flex items-center gap-1 transition-colors min-h-[44px] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
              >
                <span>Track on Journey</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>

        {!editingGoal ? (
          profile?.primary_goal ? (
            <div className="mt-3 space-y-4">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground leading-snug">
                {profile.primary_goal}
              </h2>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {profile.primary_goal_target_date && (
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-mono font-medium border border-border/80 bg-background/80 text-foreground tabular-nums">
                    <Calendar className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    <span>
                      Target:{" "}
                      {new Date(
                        profile.primary_goal_target_date.includes("T")
                          ? profile.primary_goal_target_date
                          : `${profile.primary_goal_target_date}T12:00:00`
                      ).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                    {daysRemaining !== null && (
                      <span className="text-muted-foreground">
                        ({daysRemaining === 0 ? "Today" : `${daysRemaining}d left`})
                      </span>
                    )}
                  </span>
                )}

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-[44px] rounded-full text-[13px] text-muted-foreground hover:text-foreground gap-1.5 px-4 active:scale-[0.98]"
                  onClick={startEditing}
                >
                  <Pencil className="size-3.5" aria-hidden="true" />
                  <span>Edit Goal</span>
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              <p className="text-sm text-muted-foreground leading-relaxed">
                No North Star goal set yet. Setting a primary milestone links your daily commitments to a long-term trajectory.
              </p>
              <Button
                type="button"
                size="sm"
                className="rounded-[12px] min-h-[44px] px-5 bg-primary hover:bg-primary-hover text-primary-foreground text-[13px] font-medium gap-1.5 active:scale-[0.98]"
                onClick={startEditing}
              >
                <Target className="size-3.5" aria-hidden="true" />
                <span>Set Your Primary Goal</span>
              </Button>
            </div>
          )
        ) : (
          <form
            onSubmit={handleSubmit}
            className="mt-5 space-y-4"
            onKeyDown={(e) => {
              if (e.key === "Escape" && !saving) {
                e.preventDefault();
                cancelEditing();
              }
            }}
          >
            <div className="space-y-3.5">
              <div>
                <label
                  htmlFor="goal-input"
                  className="text-[13px] font-medium text-foreground block mb-1.5"
                >
                  What is your primary focus or milestone?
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
                  placeholder="e.g. Master system architecture & ship production MVP"
                  aria-label="Primary goal"
                  disabled={saving}
                  autoFocus
                  className="min-h-11 rounded-xl"
                />
              </div>
              <div className="space-y-2">
                <label
                  htmlFor="target-date-input"
                  className="text-[13px] font-medium text-foreground block"
                >
                  Target milestone date <span className="text-muted-foreground font-normal">(optional)</span>
                </label>

                {/* 1-Tap Horizon Presets */}
                <div className="flex flex-wrap gap-2 pt-0.5 pb-1">
                  <button
                    type="button"
                    onClick={() => setDaysFromToday(90)}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 hover:bg-primary/15 min-h-[44px] px-3 py-1.5 font-sans text-[13px] font-medium text-primary transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span>★ Lock 90-Day Horizon (Recommended)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDaysFromToday(60)}
                    disabled={saving}
                    className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-muted/40 hover:bg-muted min-h-[44px] px-3 py-1.5 font-sans text-[13px] font-medium text-muted-foreground hover:text-foreground transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span>60-Day Sprint</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDaysFromToday(30)}
                    disabled={saving}
                    className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-muted/40 hover:bg-muted min-h-[44px] px-3 py-1.5 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span>30-Day Calibration</span>
                  </button>
                </div>

                <Input
                  id="target-date-input"
                  name="targetDate"
                  type="date"
                  value={targetDate}
                  onChange={(event) => setTargetDate(event.target.value)}
                  aria-label="Goal target date"
                  disabled={saving}
                  className="min-h-11 rounded-xl w-full sm:w-64 font-sans text-[13px]"
                />
              </div>
            </div>
            {/* Fix 5: Rename detachment warning — shown on first Save when the
                new name would silently drop linked quests from trajectory.
                Second Save click confirms and proceeds. */}
            {goalRenameWarning !== null && goalRenameWarning > 0 && (
              <div
                className="rounded-[12px] border border-primary/35 bg-primary/10 px-3.5 py-2.5 text-[13px] text-foreground"
                role="alert"
              >
                <span className="font-semibold">Heads up:</span> Renaming your goal will detach{" "}
                <span className="font-mono font-semibold tabular-nums">{goalRenameWarning}</span> linked task
                {goalRenameWarning === 1 ? "" : "s"} from your trajectory — those steps will
                no longer count toward your progress. Click Save again to confirm, or Cancel to
                keep the current name.
              </div>
            )}

            <div className="flex gap-2.5 pt-1">
              <Button type="submit" className="min-h-[44px] rounded-[12px] px-5 text-[13px] font-medium tracking-tight bg-primary hover:bg-primary-hover text-primary-foreground transition-colors duration-150 active:scale-[0.98] whitespace-nowrap" disabled={saving}>
                {saving ? "Saving…" : goalRenameWarning !== null ? "Confirm Rename" : "Save Goal"}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-[44px] rounded-[12px] px-5 text-[13px] font-medium tracking-tight transition-colors duration-150 active:scale-[0.98] whitespace-nowrap"
                onClick={cancelEditing}
                disabled={saving}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        {saveError && (
          <p className="mt-3 flex items-center gap-1.5 text-[13px] font-medium text-foreground" role="alert">
            <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Unable to update goal. Please try again.</span>
          </p>
        )}
        {saveSuccess && !saveError && !editingGoal && (
          <p className="mt-3 text-[13px] text-kinetic-ink font-medium" role="status">
            ✓ Goal updated successfully.
          </p>
        )}
      </section>

      {/* ── 3. Personal Execution & History (UNBOXED HAIRLINE RECORD) ── */}
      <section
        className="space-y-4 pt-1"
        aria-labelledby="execution-summary-heading"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 id="execution-summary-heading" className="text-base sm:text-lg font-bold text-foreground">
              Personal Execution Record
            </h2>
            <p className="text-[13px] text-muted-foreground mt-0.5">
              Verified daily focus commitments and routine completion history.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            asChild
            className="rounded-full min-h-[44px] px-4 text-[13px] font-semibold gap-2 border-border/80 hover:bg-muted/60 self-start sm:self-auto shrink-0 active:scale-[0.98]"
          >
            <Link to="/profile/history">
              <History className="size-3.5 text-kinetic-ink" aria-hidden="true" />
              <span>View Full History</span>
              <ChevronRight className="size-3.5 ml-0.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-0 sm:divide-x divide-border/50 border-t border-b border-border/50 py-5">
          {/* Metric 1: Overall Follow-Through */}
          <div className="sm:pr-6 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground">
              <CheckCircle2 className="size-4 text-kinetic-ink shrink-0" aria-hidden="true" />
              <span>Overall Follow-Through</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-foreground">
                {overallFollowThroughRate !== null ? `${overallFollowThroughRate}%` : "—"}
              </span>
              <span className="text-xs text-muted-foreground font-mono tabular-nums">
                ({followThrough.completed} of {followThrough.total} honored)
              </span>
            </div>
            <p className="text-[13px] text-muted-foreground leading-snug">
              Ratio of completed commitments across all active days.
            </p>
          </div>

          {/* Metric 2: North Star Goal Steps */}
          <div className="sm:pl-6 space-y-1.5 pt-4 sm:pt-0 border-t sm:border-t-0 border-border/50">
            <div className="flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground">
              <Target className="size-4 text-kinetic-ink shrink-0" aria-hidden="true" />
              <span>Milestone Steps Completed</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-foreground">
                {goalStats.completed}
              </span>
              {goalStats.linked > 0 && (
                <span className="text-xs text-muted-foreground font-mono tabular-nums">
                  ({goalCompletionRate}% goal commitment rate)
                </span>
              )}
            </div>
            <p className="text-[13px] text-muted-foreground leading-snug">
              {profile?.primary_goal
                ? `Steps linked directly to "${profile.primary_goal}".`
                : "Steps contributing to your active long-term goal."}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

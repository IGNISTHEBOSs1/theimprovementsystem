import { FormEvent, useEffect, useState, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  ArrowLeft,
  Sun,
  Moon,
  Monitor,
  AlertTriangle,
  Clock,
  ShieldCheck,
  Download,
  LogOut,
  User,
  Palette,
  Volume2,
  CheckCircle2,
  Lock,
  RefreshCw,
  Sliders,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InUiSelect, type SelectOption } from "@/components/ui/in-ui-select";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { UpdateManagerCard } from "@/components/shared/UpdateManagerCard";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/hooks/useAuth";
import { useDashboardDataContext } from "@/providers/DashboardDataProvider";
import { useThemeContext, type ThemeMode } from "@/providers/ThemeProvider";
import { useSoundEffects } from "@/hooks/useSoundEffects";
import { detectDeviceTimezone } from "@/lib/serverTime";
import { buildDataExportPayload } from "@/lib/exportData";

// Founder Decision (Profile/Settings separation chunk): timezone,
// session, and account-data controls moved here verbatim from Profile —
// same logic, same validation, same confirmations, same security
// behavior. Profile's job is identity/goal/history; this page's job is
// system-level control over the account itself.
//
const FALLBACK_TIMEZONES = [
  "UTC",
  "Africa/Cairo", "Africa/Johannesburg", "Africa/Lagos", "Africa/Nairobi",
  "America/Anchorage", "America/Argentina/Buenos_Aires", "America/Bogota", "America/Chicago", "America/Denver",
  "America/Halifax", "America/Los_Angeles", "America/Mexico_City", "America/New_York", "America/Phoenix", "America/Santiago", "America/Sao_Paulo", "America/Toronto", "America/Vancouver",
  "Asia/Bangkok", "Asia/Colombo", "Asia/Dhaka", "Asia/Dubai", "Asia/Hong_Kong", "Asia/Jakarta", "Asia/Jerusalem", "Asia/Karachi", "Asia/Kathmandu", "Asia/Kolkata", "Asia/Kuala_Lumpur", "Asia/Manila", "Asia/Riyadh", "Asia/Seoul", "Asia/Shanghai", "Asia/Singapore", "Asia/Taipei", "Asia/Tokyo",
  "Atlantic/Reykjavik",
  "Australia/Adelaide", "Australia/Brisbane", "Australia/Melbourne", "Australia/Perth", "Australia/Sydney",
  "Europe/Amsterdam", "Europe/Athens", "Europe/Berlin", "Europe/Dublin", "Europe/Helsinki", "Europe/Istanbul", "Europe/Lisbon", "Europe/London", "Europe/Madrid", "Europe/Paris", "Europe/Rome", "Europe/Stockholm", "Europe/Warsaw", "Europe/Zurich",
  "Pacific/Auckland", "Pacific/Fiji", "Pacific/Honolulu",
];

function getAllTimezones(): string[] {
  try {
    // @ts-expect-error — supportedValuesOf is supported in modern runtimes
    if (typeof Intl?.supportedValuesOf === "function") {
      // @ts-expect-error — see above
      return Intl.supportedValuesOf("timeZone");
    }
  } catch {
    // fall through
  }
  return FALLBACK_TIMEZONES;
}

const ALL_TIMEZONES = getAllTimezones();

function getTimezoneGroups(): [string, string[]][] {
  const groups: Record<string, string[]> = {};
  for (const tz of ALL_TIMEZONES) {
    const parts = tz.split("/");
    const groupName = parts.length > 1 ? parts[0] : "Global & Other";
    if (!groups[groupName]) {
      groups[groupName] = [];
    }
    groups[groupName].push(tz);
  }
  return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
}

const TIMEZONE_GROUPS = getTimezoneGroups();

export default function Settings() {
  const navigate = useNavigate();
  const { user, profile, updateProfile, signOut, resetGameProgress, deleteAccount } = useAuth();
  const { mode, setMode } = useThemeContext();
  const { state, reload } = useDashboardDataContext();
  const {
    soundEnabled,
    setSoundEnabled,
    playSuccess,
    playButtonPress,
    playToggle,
    playConfirmation,
    playDestructive,
    playError,
  } = useSoundEffects();

  const [timezone, setTimezone] = useState(profile?.timezone ?? "");
  const [tzSaving, setTzSaving] = useState(false);
  const [tzError, setTzError] = useState<string | null>(null);
  const [tzSuccess, setTzSuccess] = useState(false);

  const [signingOut, setSigningOut] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);

  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const [exporting, setExporting] = useState(false);

  const detectedTz = detectDeviceTimezone();
  const isTimezoneSynced = timezone.trim().toLowerCase() === detectedTz.toLowerCase();

  useEffect(() => {
    setTimezone(profile?.timezone ?? "");
  }, [profile?.timezone]);

  const timezoneOptions = useMemo<SelectOption[]>(() => {
    const list: SelectOption[] = [];
    if (detectedTz) {
      list.push({
        value: detectedTz,
        label: `Detected Device Zone (${detectedTz})`,
        group: "Recommended",
      });
    }
    if (profile?.timezone && profile.timezone !== detectedTz) {
      list.push({
        value: profile.timezone,
        label: `Current Profile Zone (${profile.timezone})`,
        group: "Recommended",
      });
    }
    list.push({
      value: "UTC",
      label: "UTC (Coordinated Universal Time)",
      group: "Recommended",
    });

    for (const [groupName, tzs] of TIMEZONE_GROUPS) {
      for (const tz of tzs) {
        if (tz === detectedTz || tz === profile?.timezone || tz === "UTC") continue;
        list.push({
          value: tz,
          label: tz.replace(/_/g, " "),
          group: groupName,
        });
      }
    }
    return list;
  }, [detectedTz, profile?.timezone]);

  const handleTimezoneSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = timezone.trim();
    setTzError(null);
    setTzSuccess(false);

    if (!trimmed) {
      setTzError("A timezone is needed for your daily tasks and trajectory to reset on the right day.");
      playError();
      return;
    }
    const known = ALL_TIMEZONES;
    if (known && !known.includes(trimmed) && trimmed !== "UTC") {
      setTzError(`"${trimmed}" isn't a recognized timezone.`);
      playError();
      return;
    }

    setTzSaving(true);
    const { error, profile: saved } = await updateProfile({ timezone: trimmed });
    setTzSaving(false);
    if (error || !saved) {
      setTimezone(profile?.timezone ?? "");
      setTzError("That didn't go through. You can try again.");
      playError();
      return;
    }
    setTimezone(saved.timezone ?? "");
    setTzSuccess(true);
    playSuccess();
  };

  const handleSyncDetectedTimezone = async () => {
    if (!detectedTz) return;
    setTzError(null);
    setTzSuccess(false);
    setTimezone(detectedTz);
    setTzSaving(true);
    const { error, profile: saved } = await updateProfile({ timezone: detectedTz });
    setTzSaving(false);
    if (error || !saved) {
      setTimezone(profile?.timezone ?? "");
      setTzError("Could not save device timezone. Please try again.");
      playError();
      return;
    }
    setTimezone(saved.timezone ?? "");
    setTzSuccess(true);
    playSuccess();
  };

  const handleSignOut = async () => {
    try {
      setSigningOut(true);
      playButtonPress();
      await signOut();
    } catch (err) {
      console.error("[Settings] Sign out error:", err);
    } finally {
      setSigningOut(false);
      navigate("/auth", { replace: true });
    }
  };

  const executeReset = async () => {
    setResetDialogOpen(false);
    setResetError(false);
    setResetSuccess(false);
    setResetting(true);
    try {
      await resetGameProgress();
      await reload();
      setResetSuccess(true);
      playSuccess();
    } catch {
      setResetError(true);
      playError();
    } finally {
      setResetting(false);
    }
  };

  const executeDelete = async () => {
    setDeleteDialogOpen(false);
    setDeleteError(false);
    setDeleting(true);
    try {
      playDestructive();
      await deleteAccount();
      navigate("/auth");
    } catch {
      setDeleteError(true);
      playError();
      setDeleting(false);
    }
  };

  const handleExportVault = () => {
    setExporting(true);
    try {
      const exportPayload = buildDataExportPayload({
        profile,
        quests: state?.quests ?? [],
        themeMode: mode,
        deviceDetectedTimezone: detectedTz,
      });

      const dataBlob = new Blob([JSON.stringify(exportPayload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(dataBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `kinetic-data-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } finally {
      setTimeout(() => setExporting(false), 600);
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-3 sm:px-6 lg:px-8 pt-2 pb-6 sm:py-8 space-y-6">
      <PageHeader
        eyebrow="Preferences"
        title="Settings."
        description="Appearance, audio feedback, timezone schedule, and account controls."
      >
        <Button variant="outline" size="sm" asChild className="shrink-0 gap-1.5 rounded-xl border-border/80 text-xs font-medium active:scale-[0.98]">
          <Link to="/profile">
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Back to profile</span>
          </Link>
        </Button>
      </PageHeader>

      <div className="space-y-6">
        {/* ── 1. EXPERIENCE & PREFERENCES ── */}
        <div>
          <h2 id="experience-heading" className="apple-section-header">
            Experience & Display
          </h2>
          <div className="apple-grouped-card divide-y divide-border/40">
            {/* Row 1: Appearance Mode */}
            <div className="p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-3">
                <div className="apple-icon-badge bg-gradient-to-b from-[#005EC4] to-[#004CA0]">
                  <Palette className="size-4 text-white" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-[14px] font-semibold text-foreground tracking-tight block">
                    Appearance
                  </span>
                  <p className="text-[12px] text-muted-foreground">
                    {mode === "light"
                      ? "Solar Light: High contrast surfaces for well-lit environments."
                      : mode === "dark"
                      ? "Obsidian Dark: Deep matte contrast for reduced eye strain."
                      : "Auto: Automatically aligns with your operating system preference."}
                  </p>
                </div>
              </div>
              <div className="pt-1">
                <Tabs
                  value={mode}
                  onValueChange={(val) => {
                    playToggle();
                    setMode(val as ThemeMode);
                  }}
                  className="w-full"
                >
                  <TabsList className="grid grid-cols-3 w-full h-9 p-[2px] rounded-[9px] bg-black/[0.06] dark:bg-white/[0.12]">
                    <TabsTrigger
                      value="light"
                      className="flex items-center justify-center gap-1.5 h-7 rounded-[7px] text-[13px] font-medium transition-all text-muted-foreground data-[state=active]:bg-white dark:data-[state=active]:bg-[#636366] data-[state=active]:text-foreground data-[state=active]:shadow-xs active:scale-[0.98]"
                    >
                      <Sun className="size-3.5" aria-hidden="true" />
                      <span>Light</span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="dark"
                      className="flex items-center justify-center gap-1.5 h-7 rounded-[7px] text-[13px] font-medium transition-all text-muted-foreground data-[state=active]:bg-white dark:data-[state=active]:bg-[#636366] data-[state=active]:text-foreground data-[state=active]:shadow-xs active:scale-[0.98]"
                    >
                      <Moon className="size-3.5" aria-hidden="true" />
                      <span>Dark</span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="system"
                      className="flex items-center justify-center gap-1.5 h-7 rounded-[7px] text-[13px] font-medium transition-all text-muted-foreground data-[state=active]:bg-white dark:data-[state=active]:bg-[#636366] data-[state=active]:text-foreground data-[state=active]:shadow-xs active:scale-[0.98]"
                    >
                      <Monitor className="size-3.5" aria-hidden="true" />
                      <span>Auto</span>
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
            </div>

            {/* Row 2: Sound Effects */}
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="apple-icon-badge bg-gradient-to-b from-[#FF2D55] to-[#E02449]">
                  <Volume2 className="size-4 text-white" aria-hidden="true" />
                </div>
                <div>
                  <label htmlFor="sound-toggle" className="cursor-pointer">
                    <span className="text-[14px] font-semibold text-foreground tracking-tight block">
                      Sound Effects
                    </span>
                    <p className="text-[12px] text-muted-foreground">
                      Tactile acoustic feedback on completions, toggles, and buttons.
                    </p>
                  </label>
                </div>
              </div>

              <div className="flex items-center gap-2.5 self-end sm:self-auto shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => playSuccess()}
                  disabled={!soundEnabled}
                  className="h-8 px-3 text-[12px] font-medium tracking-tight gap-1.5 rounded-lg border-border/80 transition-all duration-150 active:scale-[0.97]"
                >
                  <span>Tone</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => playButtonPress()}
                  disabled={!soundEnabled}
                  className="h-8 px-3 text-[12px] font-medium tracking-tight gap-1.5 rounded-lg border-border/80 transition-all duration-150 active:scale-[0.97]"
                >
                  <span>Click</span>
                </Button>
                <Switch
                  id="sound-toggle"
                  checked={soundEnabled}
                  onCheckedChange={(val) => {
                    setSoundEnabled(val);
                  }}
                />
              </div>
            </div>
          </div>
          <p className="apple-section-footer">
            Kinetic uses tactile audio feedback and high-contrast surfaces designed for mathematical clarity.
          </p>
        </div>

        {/* ── 2. TIMEZONE & DAILY SCHEDULE ── */}
        <div>
          <h2 id="timezone-heading" className="apple-section-header">
            Timezone & Daily Reset
          </h2>
          <div className="apple-grouped-card divide-y divide-border/40">
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="apple-icon-badge bg-gradient-to-b from-[#FF9500] to-[#E07E00]">
                  <Clock className="size-4 text-white" aria-hidden="true" />
                </div>
                <div>
                  <span className="text-[14px] font-semibold text-foreground tracking-tight block">
                    Daily Reset Schedule
                  </span>
                  <p className="text-[12px] text-muted-foreground">
                    Detected zone: <strong className="text-foreground font-mono font-medium">{detectedTz}</strong>
                  </p>
                </div>
              </div>

              {!isTimezoneSynced ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleSyncDetectedTimezone()}
                  disabled={tzSaving}
                  className="h-8 px-3 text-[12px] font-medium gap-1.5 active:scale-[0.98] self-start sm:self-auto rounded-lg border-border/80"
                >
                  <RefreshCw className={`size-3 ${tzSaving ? "animate-spin" : ""}`} />
                  <span>Sync to Browser</span>
                </Button>
              ) : (
                <span className="text-[12px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1.5 self-start sm:self-auto px-2.5 py-1 rounded-full bg-emerald-500/10">
                  <CheckCircle2 className="size-3.5" />
                  Synchronized
                </span>
              )}
            </div>

            <div className="p-4 sm:p-5 space-y-3">
              <form onSubmit={handleTimezoneSubmit} className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <InUiSelect
                    value={timezone}
                    onChange={(val) => {
                      setTimezone(val);
                      setTzSuccess(false);
                      setTzError(null);
                    }}
                    options={timezoneOptions}
                    placeholder="Select your region or timezone…"
                    searchPlaceholder="Search timezone, city, or region…"
                    disabled={tzSaving}
                  />
                </div>
                <Button
                  type="submit"
                  className="h-10 px-5 shrink-0 font-medium tracking-tight text-[13px] bg-cobalt hover:bg-cobalt-hover text-cobalt-ink shadow-xs transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cobalt/35 rounded-xl"
                  disabled={tzSaving || !timezone}
                >
                  {tzSaving ? "Saving…" : "Save Region"}
                </Button>
              </form>

              {tzError && (
                <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/30 text-xs text-destructive flex items-center gap-2" role="alert">
                  <AlertTriangle className="size-3.5 shrink-0" />
                  <span>{tzError}</span>
                </div>
              )}
              {tzSuccess && !tzError && (
                <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-2" role="status">
                  <CheckCircle2 className="size-3.5 shrink-0" />
                  <span>Timezone updated. Daily commitments will reset at midnight in this zone.</span>
                </div>
              )}
            </div>
          </div>
          <p className="apple-section-footer">
            Your single Primary Focus and up to 5 Routines reset at 00:00:00 local time.
          </p>
        </div>

        {/* ── 3. DATA SOVEREIGNTY & PRIVACY ── */}
        <div>
          <h2 id="privacy-heading" className="apple-section-header">
            Privacy & Data Sovereignty
          </h2>
          <div className="apple-grouped-card divide-y divide-border/40">
            <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="apple-icon-badge bg-gradient-to-b from-[#34C759] to-[#28A745]">
                  <Lock className="size-4 text-white" aria-hidden="true" />
                </div>
                <div>
                  <span className="text-[14px] font-semibold text-foreground tracking-tight block">
                    Hybrid Storage &amp; Sync
                  </span>
                  <p className="text-[12px] text-muted-foreground">
                    UI preferences stay cached on your device for instant responsiveness; signed-in trajectory data syncs over HTTPS.
                  </p>
                </div>
              </div>
              <span className="text-[12px] text-emerald-600 dark:text-emerald-400 font-medium px-2.5 py-0.5 rounded-full bg-emerald-500/10 shrink-0">
                Active
              </span>
            </div>

            <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="apple-icon-badge bg-gradient-to-b from-[#30B0C7] to-[#00838F]">
                  <ShieldCheck className="size-4 text-white" aria-hidden="true" />
                </div>
                <div>
                  <span className="text-[14px] font-semibold text-foreground tracking-tight block">
                    Zero Third-Party Trackers
                  </span>
                  <p className="text-[12px] text-muted-foreground">
                    No analytics trackers, advertising pixels, or external telemetry brokers.
                  </p>
                </div>
              </div>
              <span className="text-[12px] text-emerald-600 dark:text-emerald-400 font-medium px-2.5 py-0.5 rounded-full bg-emerald-500/10 shrink-0">
                Enforced
              </span>
            </div>

            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="apple-icon-badge bg-gradient-to-b from-[#5856D6] to-[#4338CA]">
                  <Download className="size-4 text-white" aria-hidden="true" />
                </div>
                <div>
                  <span className="text-[14px] font-semibold text-foreground tracking-tight block">
                    Export Data Backup
                  </span>
                  <p className="text-[12px] text-muted-foreground">
                    Download a complete JSON backup of your profile, timezone, and commitment history.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportVault}
                disabled={exporting}
                className="h-9 px-4 text-[12px] font-medium gap-2 active:scale-[0.98] shrink-0 rounded-xl border-border/80 self-start sm:self-auto"
              >
                <Download className="size-3.5" />
                <span>{exporting ? "Generating…" : "Export JSON"}</span>
              </Button>
            </div>
          </div>
          <p className="apple-section-footer">
            Your trajectory data is sovereign and never brokered to third-party data networks.
          </p>
        </div>

        {/* ── 4. APPLICATION & SYSTEM UPDATES ── */}
        <UpdateManagerCard />

        {/* ── 5. ACCOUNT & SESSION ── */}
        <div>
          <h2 id="session-heading" className="apple-section-header">
            Account & Session
          </h2>
          <div className="apple-grouped-card divide-y divide-border/40">
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
              <div className="flex items-center gap-3">
                <div className="apple-icon-badge bg-gradient-to-b from-[#8E8E93] to-[#636366]">
                  <User className="size-4 text-white" aria-hidden="true" />
                </div>
                <div>
                  <span className="text-[14px] font-semibold text-foreground tracking-tight block">
                    {user?.email || profile?.username || "Authenticated User"}
                  </span>
                  {profile?.created_at && (
                    <p className="text-[12px] text-muted-foreground mt-0.5">
                      Member since {new Date(profile.created_at).toLocaleDateString()}
                    </p>
                  )}
                </div>
              </div>

              <Button
                variant="outline"
                className="h-9 px-4 text-[12px] font-medium gap-2 active:scale-[0.98] shrink-0 rounded-xl border-border/80 self-start sm:self-auto"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
              >
                <LogOut className="size-3.5" />
                <span>{signingOut ? "Signing out…" : "Sign Out"}</span>
              </Button>
            </div>
          </div>
        </div>

        {/* ── 6. MEMBERSHIP & EARLY ACCESS ── */}
        <div>
          <h2 id="subscription-heading" className="apple-section-header">
            Membership &amp; Early Access
          </h2>
          <div className="apple-grouped-card divide-y divide-border/40">
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="apple-icon-badge bg-gradient-to-b from-[#AF52DE] to-[#8E44AD]">
                  <ShieldCheck className="size-4 text-white" aria-hidden="true" />
                </div>
                <div>
                  <span className="text-[14px] font-semibold text-foreground tracking-tight block">
                    Early Access · 14-Day Pro Preview
                  </span>
                  <p className="text-[12px] text-muted-foreground mt-0.5">
                    Includes a zero-card 14-day Pro preview. Core 1+5 and the 30-day ±10% buffer stay free, and Early Access remains unblocked while live billing is offline.
                  </p>
                </div>
              </div>

              <Badge
                variant="outline"
                className="border-emerald-500/40 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 text-xs font-mono self-start sm:self-auto"
              >
                Early Access · Free
              </Badge>
            </div>

            <div className="p-4 sm:p-5 flex flex-col sm:flex-row gap-2.5">
              <Button
                type="button"
                className="h-10 px-5 text-[13px] font-medium tracking-tight rounded-xl bg-cobalt hover:bg-cobalt-hover text-cobalt-ink shadow-xs transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cobalt/35 cursor-pointer"
                onClick={() => navigate("/subscription")}
              >
                <span>View Early Access &amp; Planned Tiers</span>
              </Button>
            </div>
          </div>
          <p className="apple-section-footer">
            No card or recurring charge is active during Early Access.
          </p>
        </div>

        {/* ── 6B. LEGAL, PRIVACY & OPEN-SOURCE LICENSES ── */}
        <div>
          <h2 id="legal-heading" className="apple-section-header">
            Legal &amp; Open-Source Notices
          </h2>
          <div className="apple-grouped-card divide-y divide-border/40">
            <div className="p-4 sm:p-5 flex flex-wrap gap-2.5">
              <Link to="/privacy" className="text-xs font-medium text-cobalt dark:text-sky-400 hover:underline px-2 py-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt">
                Privacy Policy
              </Link>
              <Link to="/terms" className="text-xs font-medium text-cobalt dark:text-sky-400 hover:underline px-2 py-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt">
                Terms &amp; Conditions
              </Link>
              <Link to="/cookies" className="text-xs font-medium text-cobalt dark:text-sky-400 hover:underline px-2 py-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt">
                Cookie &amp; Hybrid Storage Policy
              </Link>
              <Link to="/refund-policy" className="text-xs font-medium text-cobalt dark:text-sky-400 hover:underline px-2 py-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt">
                Refund Policy
              </Link>
              <Link to="/account-deletion" className="text-xs font-medium text-cobalt dark:text-sky-400 hover:underline px-2 py-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt">
                Account Deletion Guide
              </Link>
            </div>
            <div className="p-4 sm:p-5 space-y-1.5 text-[12px] text-muted-foreground leading-relaxed">
              <p className="font-semibold text-foreground text-[13px]">Open-Source Software &amp; Font Notices</p>
              <p>
                Built with React, Vite, Tailwind CSS, Radix UI, Framer Motion, and Lucide Icons (MIT / ISC), Supabase JS SDK (MIT), Remix Icon (Remix Icon License v1.0), Cuelume (MIT), DOMPurify / bundled dependencies (MPL-2.0 / Apache-2.0), self-hosted Inter, Instrument Serif, JetBrains Mono, and Orbitron typefaces (SIL Open Font License 1.1), and Natural Earth 110m map geometry (Public Domain).
              </p>
            </div>
          </div>
        </div>

        {/* ── 7. DATA RESET & ACCOUNT MANAGEMENT ── */}
        <div>
          <h2 id="account-management-heading" className="apple-section-header text-destructive">
            Danger Zone & Account Management
          </h2>
          <div className="apple-grouped-card divide-y divide-border/40">
            {/* Level 1: Reset Trajectory Progress */}
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
              <div className="flex items-start gap-3 max-w-xl">
                <div className="apple-icon-badge bg-gradient-to-b from-[#FF9500] to-[#E07E00] shrink-0 mt-0.5">
                  <AlertTriangle className="size-4 text-white" aria-hidden="true" />
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] font-semibold text-foreground tracking-tight">
                      Reset Trajectory Progress
                    </span>
                    <Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-400 text-[10px] px-1.5 py-0 font-medium">
                      Data Reset
                    </Badge>
                  </div>
                  <p className="text-[12px] text-muted-foreground leading-relaxed">
                    Clears all completed and active task records to start your trajectory anew. Your login credentials, username, and primary goal remain completely safe.
                  </p>
                </div>
              </div>

              <Button
                variant="outline"
                className="h-9 px-4 shrink-0 border-amber-500/40 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10 font-medium tracking-tight text-[12px] transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-500/35 rounded-xl self-start sm:self-auto"
                onClick={() => setResetDialogOpen(true)}
                disabled={resetting}
              >
                {resetting ? "Resetting…" : "Reset Progress"}
              </Button>
            </div>

            {/* Level 2: Permanently Delete Account */}
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
              <div className="flex items-start gap-3 max-w-xl">
                <div className="apple-icon-badge bg-gradient-to-b from-[#FF3B30] to-[#D92C23] shrink-0 mt-0.5">
                  <AlertTriangle className="size-4 text-white" aria-hidden="true" />
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] font-semibold text-destructive tracking-tight">
                      Permanently Delete Account
                    </span>
                    <Badge variant="destructive" className="text-[10px] px-1.5 py-0 font-semibold">
                      Irreversible
                    </Badge>
                  </div>
                  <p className="text-[12px] text-muted-foreground leading-relaxed">
                    Permanently deletes your account login, profile, primary focus, and all stored task history from the server. You will be signed out immediately.
                  </p>
                </div>
              </div>

              <Button
                variant="destructive"
                className="h-9 px-4 shrink-0 bg-red-600 hover:bg-red-700 text-white font-medium tracking-tight text-[12px] transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-destructive/35 rounded-xl self-start sm:self-auto"
                onClick={() => setDeleteDialogOpen(true)}
                disabled={deleting}
              >
                {deleting ? "Deleting…" : "Delete Account"}
              </Button>
            </div>
          </div>
          {resetError && (
            <p className="text-xs text-destructive flex items-center gap-1.5 px-4 pt-2" role="alert">
              <AlertTriangle className="size-3.5" />
              <span>Unable to reset progress. Please try again.</span>
            </p>
          )}
          {resetSuccess && !resetError && (
            <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 px-4 pt-2" role="status">
              <CheckCircle2 className="size-3.5" />
              <span>Trajectory progress has been reset.</span>
            </p>
          )}
          {deleteError && (
            <p className="text-xs text-destructive flex items-center gap-1.5 px-4 pt-2" role="alert">
              <AlertTriangle className="size-3.5 shrink-0" />
              <span>
                Unable to delete account. Please try again or email{" "}
                <a
                  href="mailto:kineticusersupport@gmail.com?subject=Kinetic%20Account%20Deletion%20Support"
                  className="underline underline-offset-2 font-medium text-foreground hover:text-cobalt"
                >
                  kineticusersupport@gmail.com
                </a>
                .
              </span>
            </p>
          )}
          <p className="apple-section-footer">
            Deleting your account permanently removes your cloud profile and clears cached Hybrid Storage data on this device.
          </p>
        </div>
      </div>

      {/* Reset Progress Alert Dialog */}
      <AlertDialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="size-5" aria-hidden="true" />
              <AlertDialogTitle>Reset trajectory progress?</AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs sm:text-sm">
              Your login credentials and primary goal remain safe and intact. Only active and historical task records will be cleared. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 gap-2">
            <AlertDialogCancel className="min-h-10 text-xs sm:text-sm">Keep my progress</AlertDialogCancel>
            <AlertDialogAction
              className="min-h-10 bg-amber-600 text-white hover:bg-amber-700 text-xs sm:text-sm font-semibold"
              onClick={() => void executeReset()}
            >
              Reset progress data
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Account Alert Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-5" aria-hidden="true" />
              <AlertDialogTitle>Permanently delete account?</AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs sm:text-sm">
              This will permanently remove your goal, profile, and all trajectory history. You will be signed out immediately. This cannot be reversed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 gap-2">
            <AlertDialogCancel className="min-h-11 text-xs sm:text-sm">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="min-h-11 bg-red-600 text-white hover:bg-red-700 text-xs sm:text-sm font-medium"
              onClick={() => void executeDelete()}
            >
              Delete account
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

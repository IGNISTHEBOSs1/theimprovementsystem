import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  User,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { InUiSelect, type SelectOption } from "@/components/ui/in-ui-select";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { removeLocalProfilePhoto } from "@/lib/localProfilePhoto";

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

const LEGAL_LINKS = [
  { to: "/privacy", label: "Privacy policy" },
  { to: "/terms", label: "Terms & conditions" },
  { to: "/cookies", label: "Storage policy" },
  { to: "/refund-policy", label: "Refund policy" },
  { to: "/account-deletion", label: "Account deletion guide" },
] as const;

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
        label: `Detected (${detectedTz})`,
        group: "Recommended",
      });
    }
    if (profile?.timezone && profile.timezone !== detectedTz) {
      list.push({
        value: profile.timezone,
        label: `Current (${profile.timezone})`,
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
      setTzError("Pick a timezone so your tasks reset on the right day.");
      playError();
      return;
    }
    if (ALL_TIMEZONES && !ALL_TIMEZONES.includes(trimmed) && trimmed !== "UTC") {
      setTzError(`"${trimmed}" isn't a recognized timezone.`);
      playError();
      return;
    }

    setTzSaving(true);
    const { error, profile: saved } = await updateProfile({ timezone: trimmed });
    setTzSaving(false);
    if (error || !saved) {
      setTimezone(profile?.timezone ?? "");
      setTzError("That didn't go through. Try again.");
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
      setTzError("Could not save device timezone. Try again.");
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
      playDestructive();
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
      await removeLocalProfilePhoto(user?.id).catch(() => undefined);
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
    <div className="w-full max-w-3xl mx-auto px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8 space-y-8">
      <header className="flex items-center gap-2">
        <Link
          to="/profile"
          aria-label="Back to Profile"
          title="Back to Profile"
          className="min-h-[44px] min-w-[44px] -ml-2 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors active:scale-[0.98] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
        </Link>
        <h1 className="text-page-title font-bold text-foreground">
          Settings
        </h1>
      </header>

      <div className="space-y-8">
        {/* ── 1. Schedule (highest impact: governs daily reset & pace math) ── */}
        <section className="space-y-3" aria-labelledby="schedule-heading">
          <h2 id="schedule-heading" className="text-centered-title font-semibold text-foreground px-1">
            Schedule
          </h2>
          <div className="apple-grouped-card divide-y divide-border">
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="apple-icon-badge bg-muted border border-border text-foreground">
                  <Clock className="size-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <span className="text-list-title font-medium text-foreground block">
                    Daily reset timezone
                  </span>
                  <p className="text-list-desc text-muted-foreground font-mono truncate">
                    {detectedTz}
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
                  className="min-h-[44px] px-4 text-btn-sm font-medium gap-2 self-start sm:self-auto rounded-[12px] whitespace-nowrap"
                >
                  <RefreshCw className={`size-3.5 ${tzSaving ? "animate-spin" : ""}`} aria-hidden="true" />
                  <span>Use device zone</span>
                </Button>
              ) : (
                <span className="text-btn-sm text-kinetic-ink font-medium inline-flex items-center gap-1.5 self-start sm:self-auto px-3 py-1 rounded-[12px] bg-primary/10">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  <span>Synced</span>
                </span>
              )}
            </div>

            <div className="p-4 sm:p-5 space-y-3">
              <form onSubmit={handleTimezoneSubmit} className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1 min-w-0">
                  <InUiSelect
                    value={timezone}
                    onChange={(val) => {
                      setTimezone(val);
                      setTzSuccess(false);
                      setTzError(null);
                    }}
                    options={timezoneOptions}
                    placeholder="Select timezone…"
                    searchPlaceholder="Search city or region…"
                    disabled={tzSaving}
                  />
                </div>
                <Button
                  type="submit"
                  loading={tzSaving}
                  className="min-h-[44px] px-5 shrink-0 font-semibold text-btn-sm gap-1.5 bg-primary hover:bg-primary-hover text-primary-foreground rounded-[12px]"
                  disabled={tzSaving || !timezone}
                >
                  {!tzSaving && <Check className="size-4 shrink-0" aria-hidden="true" />}
                  <span>{tzSaving ? "Saving…" : "Save"}</span>
                </Button>
              </form>

              {tzError && (
                <div className="p-3.5 rounded-[12px] bg-destructive/10 border border-destructive/35 text-[13px] text-destructive flex items-center gap-2" role="alert">
                  <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                  <span>{tzError}</span>
                </div>
              )}
              {tzSuccess && !tzError && (
                <div className="p-3.5 rounded-[12px] bg-primary/10 border border-primary/30 text-[13px] text-kinetic-ink flex items-center gap-2" role="status">
                  <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                  <span>Timezone saved. Tasks reset at midnight in this zone.</span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ── 2. Display & Sound (daily ergonomics) ── */}
        <section className="space-y-3" aria-labelledby="display-heading">
          <h2 id="display-heading" className="text-centered-title font-semibold text-foreground px-1">
            Display
          </h2>
          <div className="apple-grouped-card divide-y divide-border">
            <div className="p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="apple-icon-badge bg-muted border border-border text-foreground">
                  <Palette className="size-4" aria-hidden="true" />
                </div>
                <span className="text-list-title font-medium text-foreground">
                  Theme
                </span>
              </div>

              <Tabs
                value={mode}
                onValueChange={(val) => {
                  playToggle();
                  setMode(val as ThemeMode);
                }}
                className="w-full"
              >
                <TabsList className="grid grid-cols-3 w-full">
                  <TabsTrigger value="light" className="flex items-center justify-center gap-2">
                    <Sun className="size-3.5" aria-hidden="true" />
                    <span>Light</span>
                  </TabsTrigger>
                  <TabsTrigger value="dark" className="flex items-center justify-center gap-2">
                    <Moon className="size-3.5" aria-hidden="true" />
                    <span>Dark</span>
                  </TabsTrigger>
                  <TabsTrigger value="system" className="flex items-center justify-center gap-2">
                    <Monitor className="size-3.5" aria-hidden="true" />
                    <span>Auto</span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="apple-icon-badge bg-muted border border-border text-foreground">
                  <Volume2 className="size-4" aria-hidden="true" />
                </div>
                <label htmlFor="sound-toggle" className="cursor-pointer">
                  <span className="text-list-title font-medium text-foreground block">
                    Sound effects
                  </span>
                </label>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => playSuccess()}
                  disabled={!soundEnabled}
                  className="px-3.5 text-btn-sm font-medium gap-1.5 rounded-[12px] whitespace-nowrap"
                >
                  <Play className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Tone</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => playButtonPress()}
                  disabled={!soundEnabled}
                  className="px-3.5 text-btn-sm font-medium gap-1.5 rounded-[12px] whitespace-nowrap"
                >
                  <Volume2 className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Click</span>
                </Button>
                <Switch
                  id="sound-toggle"
                  checked={soundEnabled}
                  onCheckedChange={(val) => setSoundEnabled(val)}
                />
              </div>
            </div>
          </div>
        </section>

        {/* ── 3. Account & Plan ── */}
        <section className="space-y-3" aria-labelledby="account-heading">
          <h2 id="account-heading" className="text-centered-title font-semibold text-foreground px-1">
            Account
          </h2>
          <div className="apple-grouped-card divide-y divide-border">
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="apple-icon-badge bg-muted border border-border text-foreground">
                  <User className="size-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <span className="text-list-title font-medium text-foreground block truncate">
                    {user?.email || profile?.username || "Signed in"}
                  </span>
                  {profile?.created_at && (
                    <p className="text-list-desc text-muted-foreground">
                      Member since {new Date(profile.created_at).toLocaleDateString()}
                    </p>
                  )}
                </div>
              </div>

              <Button
                variant="outline"
                loading={signingOut}
                className="min-h-[44px] px-5 text-btn-sm font-medium gap-2 shrink-0 rounded-[12px] self-start sm:self-auto whitespace-nowrap"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
              >
                {!signingOut && <LogOut className="size-4" aria-hidden="true" />}
                <span>{signingOut ? "Signing out…" : "Sign out"}</span>
              </Button>
            </div>

            <Link
              to="/subscription"
              className="p-4 sm:p-5 min-h-[60px] flex items-center justify-between gap-4 hover:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="apple-icon-badge bg-primary/15 border border-primary/30 text-kinetic-ink">
                  <ShieldCheck className="size-4" aria-hidden="true" />
                </div>
                <span className="text-[15px] font-medium text-foreground">
                  Plan &amp; early access
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge variant="success" className="text-[12px] font-mono">
                  Free
                </Badge>
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
              </div>
            </Link>
          </div>
        </section>

        {/* ── 4. Data & Privacy ── */}
        <section className="space-y-3" aria-labelledby="data-heading">
          <h2 id="data-heading" className="text-[16px] font-semibold tracking-tight text-foreground px-1">
            Data &amp; privacy
          </h2>
          <div className="apple-grouped-card divide-y divide-border">
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="apple-icon-badge bg-muted border border-border text-foreground">
                  <Download className="size-4" aria-hidden="true" />
                </div>
                <div>
                  <span className="text-[15px] font-medium text-foreground block">
                    Export backup
                  </span>
                  <p className="text-[13px] text-muted-foreground">
                    Download your profile and task history as JSON.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={exporting}
                onClick={handleExportVault}
                disabled={exporting}
                className="min-h-[44px] px-5 text-[13px] font-medium gap-2 shrink-0 rounded-[12px] self-start sm:self-auto whitespace-nowrap"
              >
                {!exporting && <Download className="size-3.5" aria-hidden="true" />}
                <span>{exporting ? "Exporting…" : "Export"}</span>
              </Button>
            </div>

            <div className="p-4 sm:p-5 flex items-center gap-3 text-[13px] text-muted-foreground">
              <div className="apple-icon-badge bg-muted border border-border text-foreground">
                <Lock className="size-4" aria-hidden="true" />
              </div>
              <p className="leading-snug">
                Preferences stay cached on your device; synced account data travels over HTTPS with zero third-party trackers.
              </p>
            </div>
          </div>
        </section>

        {/* ── 5. Updates ── */}
        <UpdateManagerCard />

        {/* ── 6. Legal ── */}
        <section className="space-y-3" aria-labelledby="legal-heading">
          <h2 id="legal-heading" className="text-[16px] font-semibold tracking-tight text-foreground px-1">
            Legal
          </h2>
          <div className="apple-grouped-card divide-y divide-border">
            {LEGAL_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="min-h-[52px] px-4 sm:px-5 py-3 flex items-center justify-between gap-4 text-[14px] font-medium text-foreground hover:bg-muted/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <span>{item.label}</span>
                <ChevronRight className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
              </Link>
            ))}

            <details className="group">
              <summary className="min-h-[52px] px-4 sm:px-5 py-3 flex items-center justify-between gap-4 text-[14px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer list-none">
                <span>Open-source notices</span>
                <ChevronRight className="size-4 shrink-0 transition-transform group-open:rotate-90" aria-hidden="true" />
              </summary>
              <p className="px-4 sm:px-5 pb-4 text-[13px] text-muted-foreground leading-relaxed">
                Built with React, Vite, Tailwind CSS, Radix UI, Framer Motion, and Lucide Icons (MIT / ISC), Supabase JS SDK (MIT), Remix Icon (Remix Icon License v1.0), Cuelume (MIT), DOMPurify (MPL-2.0 / Apache-2.0), self-hosted Inter and JetBrains Mono typefaces (SIL Open Font License 1.1), and Natural Earth 110m map geometry (Public Domain).
              </p>
            </details>
          </div>
        </section>

        {/* ── 7. Danger Zone (isolated with semantic destructive indicators) ── */}
        <section className="space-y-3" aria-labelledby="danger-zone-heading">
          <div className="flex items-center gap-2 px-1">
            <AlertTriangle className="size-4 text-destructive shrink-0" aria-hidden="true" />
            <h2 id="danger-zone-heading" className="text-[16px] font-semibold tracking-tight text-destructive">
              Danger zone
            </h2>
          </div>

          <div className="rounded-[20px] border border-destructive/40 bg-card divide-y divide-destructive/25 overflow-hidden">
            {/* Sensitive Action 1: Reset progress */}
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3 max-w-xl">
                <div className="apple-icon-badge bg-destructive/10 border border-destructive/30 text-destructive mt-0.5">
                  <RefreshCw className="size-4" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[15px] font-semibold text-foreground">
                      Reset progress
                    </span>
                    <Badge variant="destructive" className="text-[12px] px-2 py-0">
                      Sensitive
                    </Badge>
                  </div>
                  <p className="text-[13px] text-muted-foreground leading-relaxed">
                    Clears all active and completed tasks. Your login and goal stay intact.
                  </p>
                </div>
              </div>

              <Button
                variant="destructive"
                loading={resetting}
                className="min-h-[44px] px-4 shrink-0 font-medium text-[13px] gap-1.5 rounded-[12px] self-start sm:self-auto whitespace-nowrap"
                onClick={() => setResetDialogOpen(true)}
                disabled={resetting}
              >
                {!resetting && <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />}
                <span>{resetting ? "Resetting…" : "Reset progress"}</span>
              </Button>
            </div>

            {/* Sensitive Action 2: Delete account */}
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3 max-w-xl">
                <div className="apple-icon-badge bg-destructive/15 border border-destructive/40 text-destructive mt-0.5">
                  <AlertTriangle className="size-4" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[15px] font-semibold text-foreground">
                      Delete account
                    </span>
                    <Badge variant="destructive" className="text-[12px] px-2 py-0 font-semibold">
                      Irreversible
                    </Badge>
                  </div>
                  <p className="text-[13px] text-muted-foreground leading-relaxed">
                    Permanently deletes your login, profile, goal, and all task history.
                  </p>
                </div>
              </div>

              <Button
                loading={deleting}
                className="min-h-[44px] px-4 shrink-0 bg-destructive text-destructive-foreground hover:bg-destructive/90 font-semibold text-[13px] gap-1.5 rounded-[12px] self-start sm:self-auto whitespace-nowrap shadow-none"
                onClick={() => setDeleteDialogOpen(true)}
                disabled={deleting}
              >
                {!deleting && <Trash2 className="size-3.5 shrink-0" aria-hidden="true" />}
                <span>{deleting ? "Deleting…" : "Delete account"}</span>
              </Button>
            </div>
          </div>

          {resetError && (
            <p className="text-[13px] text-destructive flex items-center gap-2 px-1" role="alert">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              <span>Unable to reset progress. Try again.</span>
            </p>
          )}
          {resetSuccess && !resetError && (
            <p className="text-[13px] text-kinetic-ink flex items-center gap-2 px-1" role="status">
              <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
              <span>Progress reset.</span>
            </p>
          )}
          {deleteError && (
            <p className="text-[13px] text-destructive flex items-center gap-2 px-1" role="alert">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              <span>
                Unable to delete account. Try again or email{" "}
                <a
                  href="mailto:kineticusersupport@gmail.com?subject=Kinetic%20Account%20Deletion%20Support"
                  className="underline underline-offset-2 font-medium text-destructive"
                >
                  kineticusersupport@gmail.com
                </a>
                .
              </span>
            </p>
          )}
        </section>
      </div>

      {/* Reset Progress Alert Dialog */}
      <AlertDialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-[20px] p-5 sm:p-6">
          <AlertDialogHeader className="text-left space-y-1.5">
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              <AlertDialogTitle>Reset progress?</AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-[13px] leading-relaxed">
              Your login and goal stay intact. Active and past tasks will be cleared. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-2 grid grid-cols-2 gap-2.5">
            <AlertDialogCancel className="min-h-[44px] rounded-[12px] text-[13px] whitespace-nowrap">
              Keep data
            </AlertDialogCancel>
            <AlertDialogAction
              className="min-h-[44px] rounded-[12px] bg-destructive text-destructive-foreground hover:bg-destructive/90 text-[13px] font-semibold whitespace-nowrap"
              onClick={() => void executeReset()}
            >
              Reset progress
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Account Alert Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-[20px] p-5 sm:p-6">
          <AlertDialogHeader className="text-left space-y-1.5">
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              <AlertDialogTitle>Delete account?</AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-[13px] leading-relaxed">
              This permanently removes your login, profile, goal, and task history, and signs you out immediately. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-2 grid grid-cols-2 gap-2.5">
            <AlertDialogCancel className="min-h-[44px] rounded-[12px] text-[13px] whitespace-nowrap">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="min-h-[44px] rounded-[12px] bg-destructive text-destructive-foreground hover:bg-destructive/90 text-[13px] font-semibold whitespace-nowrap"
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

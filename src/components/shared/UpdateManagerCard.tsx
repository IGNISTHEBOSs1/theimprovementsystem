import { useState } from "react";
import { RefreshCw, Download, CheckCircle2, AlertCircle, Smartphone, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  checkForOtaUpdate,
  downloadAndStageUpdate,
  isCapacitorNative,
  BASE_WEB_VERSION,
  type OtaManifest,
} from "@/services/otaUpdateService";
import {
  checkForNativeUpdate,
  installNativeUpdate,
  type NativeReleaseManifest,
} from "@/services/nativeUpdateService";
import { soundEngine } from "@/hooks/useSoundEffects";
import { triggerHaptic } from "@/lib/haptics";

export function UpdateManagerCard() {
  const [checking, setChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [otaAvailable, setOtaAvailable] = useState<OtaManifest | null>(null);
  const [nativeAvailable, setNativeAvailable] = useState<NativeReleaseManifest | null>(null);
  const [stagingOta, setStagingOta] = useState(false);
  const [stagedSuccess, setStagedSuccess] = useState(false);
  const isNative = isCapacitorNative();

  const handleCheck = async () => {
    setChecking(true);
    setStatusMessage(null);
    setOtaAvailable(null);
    setNativeAvailable(null);
    setStagedSuccess(false);
    triggerHaptic("selection");
    soundEngine.playTap();

    try {
      // 1. Check for native APK update first
      const nativeResult = await checkForNativeUpdate();
      if (nativeResult.updateAvailable && nativeResult.availableRelease) {
        setNativeAvailable(nativeResult.availableRelease);
        setStatusMessage(`New Native APK v${nativeResult.availableRelease.version} is available.`);
        setChecking(false);
        return;
      }

      // 2. Check for web OTA update
      const otaResult = await checkForOtaUpdate();
      if (otaResult.available && otaResult.manifest) {
        setOtaAvailable(otaResult.manifest);
        setStatusMessage(`Web update v${otaResult.manifest.version} is available.`);
      } else {
        setStatusMessage("Kinetic is up to date.");
      }
    } catch {
      setStatusMessage("Unable to reach update service. Check network connection.");
    } finally {
      setChecking(false);
    }
  };

  const handleStageOta = async () => {
    if (!otaAvailable) return;
    setStagingOta(true);
    triggerHaptic("selection");
    soundEngine.playConfirmation();

    const result = await downloadAndStageUpdate(otaAvailable);
    setStagingOta(false);

    if (result.success) {
      setStagedSuccess(true);
      triggerHaptic("success");
      soundEngine.playSuccess();
      setStatusMessage(
        `Version ${otaAvailable.version} is staged. It will apply on your next launch, or you can reload now.`
      );
    } else {
      setStatusMessage(`Update download failed: ${result.error ?? "Unknown error"}`);
    }
  };

  const handleInstallApk = async () => {
    if (!nativeAvailable) return;
    triggerHaptic("selection");
    soundEngine.playConfirmation();
    await installNativeUpdate(nativeAvailable.apkUrl);
  };

  const handleReloadNow = () => {
    window.location.reload();
  };

  return (
    <div>
      <h2 className="apple-section-header">
        System & Application Updates
      </h2>
      <div className="apple-grouped-card divide-y divide-border/40">
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="apple-icon-badge bg-primary/15 border border-primary/30 text-kinetic-ink">
              <RefreshCw className="size-4" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[15px] font-semibold text-foreground tracking-tight block">
                  Kinetic System Releases
                </span>
                <Badge variant="outline" className="text-[12px] px-2 py-0.5 font-mono">
                  v{BASE_WEB_VERSION}
                </Badge>
              </div>
              <p className="text-[13px] text-muted-foreground mt-0.5">
                Automatic background updates for web and independent APK upgrades for native Android.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground font-mono self-start sm:self-auto">
            {isNative ? (
              <span className="flex items-center gap-1.5 text-[13px] text-kinetic-ink font-medium px-2.5 py-0.5 rounded-[12px] bg-primary/10">
                <Smartphone className="size-3.5" aria-hidden="true" />
                <span>Android Native</span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-[13px] text-kinetic-ink font-medium px-2.5 py-0.5 rounded-[12px] bg-primary/10">
                <Globe className="size-3.5" aria-hidden="true" />
                <span>Web Canvas</span>
              </span>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-[15px] text-foreground font-medium">
              {statusMessage ?? "Check for web updates or native APK updates."}
            </p>
            <p className="text-[13px] text-muted-foreground">
              Updates are checked over HTTPS and staged cleanly without interrupting active sessions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Default Check Button */}
            {!otaAvailable && !nativeAvailable && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={checking}
                onClick={() => void handleCheck()}
                className="min-h-[44px] px-4 rounded-[12px] text-[13px] font-medium gap-2 active:scale-[0.98] whitespace-nowrap"
              >
                <RefreshCw className={`size-3.5 ${checking ? "animate-spin" : ""}`} aria-hidden="true" />
                <span>{checking ? "Checking…" : "Check for updates"}</span>
              </Button>
            )}

            {/* Action: Staging OTA */}
            {otaAvailable && !stagedSuccess && (
              <Button
                type="button"
                size="sm"
                disabled={stagingOta}
                onClick={() => void handleStageOta()}
                className="min-h-[44px] px-4 rounded-[12px] text-[13px] font-medium gap-2 bg-primary hover:bg-primary-hover text-primary-foreground active:scale-[0.98] whitespace-nowrap"
              >
                <Download className={`size-3.5 ${stagingOta ? "motion-safe:animate-pulse" : ""}`} aria-hidden="true" />
                <span>{stagingOta ? "Downloading update…" : `Download v${otaAvailable.version}`}</span>
              </Button>
            )}

            {/* Action: Staged Success -> Reload */}
            {stagedSuccess && (
              <Button
                type="button"
                size="sm"
                onClick={handleReloadNow}
                className="min-h-[44px] px-4 rounded-[12px] text-[13px] font-medium gap-2 bg-primary hover:bg-primary-hover text-primary-foreground active:scale-[0.98] whitespace-nowrap"
              >
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                <span>Apply & Reload Now</span>
              </Button>
            )}

            {/* Action: Native APK Update */}
            {nativeAvailable && (
              <Button
                type="button"
                size="sm"
                onClick={() => void handleInstallApk()}
                className="min-h-[44px] px-4 rounded-[12px] text-[13px] font-medium gap-2 bg-primary hover:bg-primary-hover text-primary-foreground active:scale-[0.98] whitespace-nowrap"
              >
                <Download className="size-3.5" aria-hidden="true" />
                <span>Install APK v{nativeAvailable.version}</span>
              </Button>
            )}
          </div>
        </div>
      </div>
      <p className="apple-section-footer">
        App updates preserve Hybrid Storage preferences and cloud-synced data across installations.
      </p>
    </div>
  );
}

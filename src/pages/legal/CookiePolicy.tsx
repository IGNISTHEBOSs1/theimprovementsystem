import React from "react";
import { LegalPageLayout } from "@/components/shared/LegalPageLayout";

export default function CookiePolicy() {
  return (
    <LegalPageLayout
      title="Cookie & Hybrid Storage Policy"
      subtitle="Transparent breakdown of Hybrid Storage keys, cloud sync, and third-party authentication cookies."
    >
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">1. Zero First-Party Tracking Cookies</h2>
        <p>
          Kinetic sets <strong>0 first-party advertising, analytics, or cross-site tracking cookies</strong>. We do not embed third-party analytics pixels or ad networks.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">2. Strictly Necessary Local &amp; Session Storage</h2>
        <p>
          To keep the app functional across reloads and offline periods, Kinetic writes strictly necessary keys to standard browser <code>localStorage</code> and <code>sessionStorage</code>:
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-muted-foreground">
          <li>
            <code>sb-*</code> / <code>supabase.auth.*</code>: Authentication session tokens managed by Supabase Auth so you stay signed in.
          </li>
          <li>
            <code>kinetic_pending_onboarding</code>, <code>kinetic_onboarding_done</code>, <code>kinetic_paywall_completed</code>, <code>kinetic_system_preferences</code>: Temporary pre-signup onboarding selections, early-access completion state, and your chosen daily focus window.
          </li>
          <li>
            <code>kinetic_subscription_state</code>, <code>kinetic_mobile_banner_dismissed</code>: Early-access tier flag and session banner dismissal state.
          </li>
          <li>
            Theme, sound, and preload recovery keys (<code>kinetic-theme</code>, <code>kinetic-mode</code>, <code>system-sound-enabled</code>): Strictly local UI state. Legacy keys (<code>kinetic-tour-seen</code>, <code>tis_*</code>, <code>pomodoro-state</code>) are no longer written and are cleared automatically on sign-out or reset. Typography assets are self-hosted locally with zero external font network requests.
          </li>
          <li>
            <code>kinetic_local_media</code> (IndexedDB): Optional private on-device copy of your cropped profile photo. Stored strictly on this device, never uploaded to Kinetic servers, and unaffected if the original file is removed from your gallery.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">3. Google Sign-In / Identity Cookies</h2>
        <p>
          External Google Sign-In scripts are not loaded automatically during normal browsing. Only when you actively initiate Google Sign-In or Google One-Tap does Google set authentication cookies under Google&apos;s own domain and privacy terms.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">4. Managing Storage</h2>
        <p>
          You can clear cached device storage anytime via your browser settings or permanently erase all Hybrid Storage keys by signing out or deleting your account inside Settings.
        </p>
      </section>
    </LegalPageLayout>
  );
}

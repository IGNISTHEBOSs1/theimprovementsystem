import React from "react";
import { Link } from "react-router-dom";
import { LegalPageLayout } from "@/components/shared/LegalPageLayout";

export default function PrivacyPolicy() {
  return (
    <LegalPageLayout
      title="Privacy Policy"
      subtitle="How Kinetic collects, stores locally, syncs, and lets you delete your personal data."
    >
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">1. Operator &amp; Scope</h2>
        <p>
          Kinetic is an independent personal goal-tracking application operated from{" "}
          <strong>Rajasthan, India</strong> (with zero affiliation to any third-party company or institution).{" "}
          <span className="text-muted-foreground">
            [Commercial correspondence address added prior to paid launch]
          </span>
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">2. What Data We Collect &amp; Upload</h2>
        <p>When you create an account, Kinetic stores only the minimum operational fields needed to run your focus and routine workspace in our Supabase database:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-muted-foreground">
          <li>
            <strong className="text-foreground">Authentication Account (Supabase Auth):</strong> Your email address, salted/hashed password (if using email signup), or OAuth identity token if you choose Google Sign-In.
          </li>
          <li>
            <strong className="text-foreground">Profile Table (<code>public.profiles</code>):</strong> User ID, display name (<code>username</code>), your active focus text (<code>primary_goal</code>, 30/60/90-day goal), optional start and target dates (<code>primary_goal_start_date</code>, <code>primary_goal_target_date</code>), goal pause ranges (<code>goal_pauses</code>), local IANA timezone (<code>timezone</code>), onboarding flag (<code>has_completed_first_launch</code>), and timestamps.
          </li>
          <li>
            <strong className="text-foreground">Commitments Ledger (<code>public.game_state</code> &amp; <code>public.completions</code>):</strong> The titles, priority labels, role (focus vs. routine), and schedule days inside <code>quests</code>, plus an append-only completion log (<code>quest_id</code>, <code>day_key</code>, <code>units</code>, timestamps, and undo status).
          </li>
          <li>
            <strong className="text-foreground">Plan Status (<code>public.user_entitlements</code>):</strong> Your plan tier, preview/trial status, and start/end timestamps (server-owned).
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">3. Hybrid Storage Architecture (Device Cache &amp; Cloud Sync)</h2>
        <p>
          We want to be completely transparent about how your data is stored:
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-muted-foreground">
          <li>
            <strong className="text-foreground">On Your Device (Unencrypted Standard Web Storage):</strong> Interface preferences, pre-signup onboarding drafts, theme mode, and audio settings are cached in standard browser/WebView <code>localStorage</code> and <code>sessionStorage</code>. They are <strong>not encrypted</strong> at the application layer—treat physical device security accordingly.
          </li>
          <li>
            <strong className="text-foreground">On-Device Profile Photo Copy (IndexedDB):</strong> If you pick a profile photo, Kinetic saves a cropped, independent copy inside your device&apos;s private app storage (<code>kinetic_local_media</code>). It is <strong>never uploaded</strong> to Kinetic servers, stays intact even if you delete the original from your gallery, and is removed when you delete the photo in Profile, clear app data, uninstall the app, or delete your account.
          </li>
          <li>
            <strong className="text-foreground">Remote Cloud Database (Supabase, Seoul <code>ap-northeast-2</code>):</strong> Your synced account profile and task history are transmitted over HTTPS/TLS and stored in Supabase infrastructure hosted in the <code>ap-northeast-2</code> (Seoul) region with Row-Level Security (RLS) limiting reads/writes to your own authenticated User ID.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">4. Third-Party Services &amp; Data Transfers</h2>
        <ul className="list-disc pl-5 space-y-1.5 text-muted-foreground">
          <li>
            <strong className="text-foreground">Supabase Inc.:</strong> Provides authentication and Postgres database hosting in <code>ap-northeast-2</code> (Seoul).
          </li>
          <li>
            <strong className="text-foreground">Google Sign-In / Identity Services:</strong> Activated only when you choose to sign in with Google or trigger One-Tap sign-in; governed by Google&apos;s Privacy Policy.
          </li>
          <li>
            <strong className="text-foreground">GitHub Releases (Android App Updates):</strong> When using the native Android app and checking for updates, the app requests release metadata from GitHub Releases, which transmits your standard network IP address to GitHub.
          </li>
          <li>
            We do <strong>not</strong> sell your personal data, serve third-party ads, or run third-party advertising analytics pixels.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">5. Retention, Export &amp; Account Deletion</h2>
        <p>
          You can download your entire synced JSON profile and full commitment history at any time in <strong>Settings &rarr; Export Data</strong>. You can permanently delete your account—removing your database rows (<code>profiles</code>, <code>game_state</code>, <code>completions</code>, <code>user_entitlements</code>), your Supabase authentication user record, and device storage—at any time via{" "}
          <Link to="/account-deletion" className="text-foreground underline underline-offset-2 font-medium">
            Account Deletion
          </Link>{" "}
          or in Settings.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">6. Your Rights (India DPDP Act, GDPR &amp; US Privacy)</h2>
        <p>
          Depending on where you live, you have the right to access, correct, export, or erase your personal data and withdraw consent at any time. To exercise these rights or contact our grievance officer, email{" "}
          <a href="mailto:kineticusersupport@gmail.com" className="text-foreground underline underline-offset-2 font-medium">
            kineticusersupport@gmail.com
          </a>{" "}
          or{" "}
          <a href="mailto:kineticappofficial@gmail.com" className="text-foreground underline underline-offset-2 font-medium">
            kineticappofficial@gmail.com
          </a>{" "}
          (Kinetic Grievance Officer, Pending Formal Appointment).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">7. Open-Source Attribution</h2>
        <p className="text-muted-foreground">
          Kinetic uses open-source libraries and typography distributed under permissive licenses, including <strong>SIL OFL 1.1</strong> (Inter, JetBrains Mono), <strong>Remix Icon License 1.0</strong> / <strong>ISC</strong> (lucide-react), <strong>MPL-2.0</strong>, and <strong>MIT</strong> packages.
        </p>
      </section>
    </LegalPageLayout>
  );
}

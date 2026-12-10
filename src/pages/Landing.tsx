import React from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Database,
  Lock,
  ShieldCheck,
  Sun,
  Moon,
  SlidersHorizontal,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { SystemLogo } from "@/components/branding/Logo";
import ComparisonTable from "@/components/ui/comparison-table";
import { useThemeContext } from "@/providers/ThemeProvider";
import { triggerHaptic } from "@/lib/haptics";

function ThemeSwitchButton() {
  const { resolvedMode, setMode } = useThemeContext();
  const isDark = resolvedMode === "dark";

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => {
        triggerHaptic.light();
        setMode(isDark ? "light" : "dark");
      }}
      className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground gap-2"
      aria-label={`Switch to ${isDark ? "light" : "dark"} theme`}
    >
      {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
      <span className="hidden sm:inline">{isDark ? "Light" : "Dark"}</span>
    </Button>
  );
}

const CORE_PILLARS = [
  {
    icon: Lock,
    label: "Locked Daily Focus",
    title: "1 Primary Focus stays anchored today",
    description:
      "Your main commitment cannot be casually pushed to tomorrow. Either you put the work in today, or it logs honestly as unlogged inside your safety buffer.",
  },
  {
    icon: CalendarClock,
    label: "Reschedulable Routines",
    title: "Up to 5 Routines bend when life gets busy",
    description:
      "Routine tasks can be rescheduled to tomorrow or a chosen date, or paused outright, so you never tap a checkmark just to wipe an overdue list.",
  },
  {
    icon: ShieldCheck,
    label: "±10% Trajectory Buffer",
    title: "Built for real weeks, not fake streaks",
    description:
      "A 30-day free cycle absorbs 3 missed days (9 days over 90 days on Pro) without throwing you back to zero. Honest logs keep the feedback accurate.",
  },
] as const;

const DAY_FIVE_PROBLEMS = [
  "By Day 4 or 5, one overloaded afternoon threatens to break your streak.",
  "So people start tapping the checkbox anyway—logging habits they barely did just to prevent the guilt of resetting to Day 0.",
  "Once a log is dishonest, the app stops reflecting your real life and turns into an empty scoreboard.",
] as const;

const KINETIC_ANSWERS = [
  "Your 1 Primary Focus stays locked so priorities stay unmistakable.",
  "Supporting Routines reschedule cleanly to tomorrow when work runs late—no penalty, no shame.",
  "Missed days stay marked Unlogged inside your ±10% buffer so you never have to fake Day 5.",
] as const;

export default function Landing() {
  const navigate = useNavigate();

  const goToApp = () => {
    triggerHaptic.medium();
    navigate("/onboarding");
  };

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-primary/20">
      {/* ── Top Bar ── */}
      <header className="sticky top-0 z-30 border-b border-border bg-background/95">
        <div className="mx-auto max-w-6xl px-5 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 min-h-[44px] pr-2 rounded-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <SystemLogo size={26} />
            <span className="font-display font-bold text-base tracking-tight text-foreground">
              Kinetic
            </span>
          </Link>

          <nav aria-label="Primary landing navigation" className="flex items-center gap-1.5 sm:gap-2">
            <a
              href="#day-five"
              className="hidden md:inline-flex items-center min-h-[44px] px-3 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              Why Day 4–5
            </a>
            <a
              href="#how-it-works"
              className="hidden md:inline-flex items-center min-h-[44px] px-3 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              How It Works
            </a>
            <a
              href="#comparison-section"
              className="hidden md:inline-flex items-center min-h-[44px] px-3 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              Compare
            </a>
            <ThemeSwitchButton />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                triggerHaptic.light();
                navigate("/auth");
              }}
              className="min-h-[44px] px-3.5 rounded-xl text-xs font-medium"
            >
              Sign In
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={goToApp}
              className="min-h-[44px] px-4 rounded-[12px] bg-primary hover:bg-primary-hover text-primary-foreground text-[12px] font-semibold active:scale-[0.98]"
            >
              <span>Start Free</span>
              <ArrowRight className="size-3.5 ml-1.5" aria-hidden="true" />
            </Button>
          </nav>
        </div>
      </header>

      <main>
        {/* ── Hero Section ── */}
        <section className="mx-auto max-w-6xl px-5 sm:px-6 pt-12 pb-12 sm:pt-20 sm:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[12px] border border-border bg-card text-[12px] font-medium text-muted-foreground">
                <Database className="size-3.5 text-kinetic-ink shrink-0" aria-hidden="true" />
                <span>Hybrid Storage · 1 Focus + 5 Routines · ±10% Buffer</span>
              </div>

              <h1 className="text-[40px] font-bold tracking-tight text-foreground leading-[1.05] text-balance">
                Stop faking Day 5 just to save a streak number.
              </h1>

              <p className="text-[15px] text-muted-foreground leading-relaxed max-w-2xl">
                Most habit apps break around Day 4 or 5: one busy afternoon creates the pressure to tap a checkbox you didn&apos;t really earn—just to spare yourself the sadness of watching a counter drop to zero. Kinetic replaces fragile streaks with{" "}
                <strong className="font-semibold text-foreground">
                  1 locked Primary Focus
                </strong>
                ,{" "}
                <strong className="font-semibold text-foreground">
                  up to 5 reschedulable Routines
                </strong>
                , and a real{" "}
                <strong className="font-semibold text-foreground">
                  ±10% buffer cone
                </strong>
                .
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <Button
                  type="button"
                  size="lg"
                  onClick={goToApp}
                  className="min-h-[48px] px-6 rounded-[12px] bg-primary hover:bg-primary-hover text-primary-foreground text-[15px] font-semibold active:scale-[0.98]"
                >
                  <span>Start 30-Day Core Free</span>
                  <ArrowRight className="size-4 ml-2" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={() => {
                    triggerHaptic.light();
                    document
                      .getElementById("day-five")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="min-h-[48px] px-6 rounded-xl text-sm font-medium active:scale-[0.98]"
                >
                  Why Streak Apps Break
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="size-3.5 text-kinetic" aria-hidden="true" />
                  14-day Pro preview with zero card required
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="size-3.5 text-kinetic" aria-hidden="true" />
                  Hybrid Storage (device cache + HTTPS account sync)
                </span>
              </div>
            </div>

            {/* Clean Instrument Preview */}
            <div className="lg:col-span-5">
              <div className="rounded-[24px] border border-border bg-card p-3 sm:p-4">
                <div className="flex items-center justify-between px-2 pb-3 border-b border-border/70">
                  <span className="text-xs font-mono text-muted-foreground">
                    KINETIC WORKSPACE
                  </span>
                  <span className="text-[11px] font-mono text-kinetic bg-kinetic/10 border border-kinetic/25 px-2 py-0.5 rounded-full">
                    ±10% BUFFER ACTIVE
                  </span>
                </div>
                <div className="mt-3 overflow-hidden rounded-2xl border border-border bg-background">
                  <img
                    src="/assets/app-demo-fallback.png"
                    alt="Kinetic dashboard showing one Primary Focus, supporting routines, and trajectory buffer cone"
                    className="w-full h-auto block"
                    loading="eager"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Day 4-5 Honest Logging Section ── */}
        <section id="day-five" className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16">
          <div className="mb-8 max-w-2xl">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-kinetic">
              Built From Real Behavior
            </span>
            <h2 className="mt-2 text-2xl sm:text-3xl font-display font-bold tracking-tight text-foreground">
              The Day 4–5 problem no streak counter solves
            </h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              When keeping the streak alive becomes more urgent than doing the actual work, every log turns into self-deception. Kinetic removes the trigger.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-[24px] border border-border bg-card p-6 sm:p-7 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                  The Streak Trap
                </span>
                <span className="text-xs font-mono text-destructive">
                  Day 4–5 Drift
                </span>
              </div>
              <h3 className="text-lg font-display font-semibold text-foreground">
                Logging for the number instead of the task
              </h3>
              <ul className="space-y-3 pt-1">
                {DAY_FIVE_PROBLEMS.map((point) => (
                  <li key={point} className="flex items-start gap-2.5 text-sm text-muted-foreground leading-relaxed">
                    <span className="mt-2 size-1.5 rounded-full bg-destructive shrink-0" aria-hidden="true" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-[24px] border border-border bg-card p-6 sm:p-7 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-wider text-kinetic">
                  Kinetic Approach
                </span>
                <span className="text-xs font-mono text-kinetic">
                  Honest Baseline
                </span>
              </div>
              <h3 className="text-lg font-display font-semibold text-foreground">
                Stay truthful without losing momentum
              </h3>
              <ul className="space-y-3 pt-1">
                {KINETIC_ANSWERS.map((point) => (
                  <li key={point} className="flex items-start gap-2.5 text-sm text-foreground leading-relaxed">
                    <CheckCircle2 className="mt-0.5 size-4 text-kinetic shrink-0" aria-hidden="true" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ── 3 Mechanics Section ── */}
        <section id="how-it-works" className="mx-auto max-w-6xl px-5 sm:px-6 py-12 sm:py-16">
          <div className="mb-8 max-w-2xl">
            <span className="text-[12px] font-mono font-semibold uppercase tracking-wider text-muted-foreground">
              Three Constraints
            </span>
            <h2 className="mt-2 text-[20px] font-bold tracking-tight text-foreground">
              Calm mechanics that actually run in the app
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {CORE_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-[20px] border border-border bg-card p-6 space-y-3"
                >
                  <div className="inline-flex items-center gap-2 text-[12px] font-mono text-muted-foreground">
                    <Icon className="size-4 text-kinetic-ink shrink-0" aria-hidden="true" />
                    <span>{pillar.label}</span>
                  </div>
                  <h3 className="text-[15px] font-semibold text-foreground">
                    {pillar.title}
                  </h3>
                  <p className="text-[15px] text-muted-foreground leading-relaxed">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── Comparison Matrix ── */}
        <ComparisonTable onSelectPlan={goToApp} />

        {/* ── Hybrid Storage & Access Clarity ── */}
        <section className="mx-auto max-w-6xl px-5 sm:px-6 py-12 sm:py-16">
          <div className="rounded-[20px] border border-border bg-card p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-3">
              <div className="inline-flex items-center gap-2 text-[12px] font-mono text-muted-foreground">
                <SlidersHorizontal className="size-3.5 text-kinetic-ink" aria-hidden="true" />
                <span>HYBRID STORAGE &amp; TRANSPARENT ACCESS</span>
              </div>
              <h2 className="text-[20px] font-bold tracking-tight text-foreground">
                Honest about where your data lives.
              </h2>
              <p className="text-[15px] text-muted-foreground leading-relaxed max-w-2xl">
                UI preferences stay cached on your device for instant startup, while signed-in goals and tasks sync over HTTPS to Supabase under per-user Row-Level Security. Export everything in JSON or delete your account permanently in Settings—with zero ad trackers and zero forced lockouts during Early Access.
              </p>
            </div>
            <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3">
              <Button
                type="button"
                size="lg"
                onClick={goToApp}
                className="min-h-[48px] w-full rounded-[12px] bg-primary hover:bg-primary-hover text-primary-foreground text-[15px] font-semibold active:scale-[0.98]"
              >
                <span>Begin Your Cycle</span>
                <ArrowRight className="size-4 ml-2" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => {
                  triggerHaptic.light();
                  navigate("/subscription");
                }}
                className="min-h-[48px] w-full rounded-xl text-sm font-medium"
              >
                Compare Free &amp; Pro Plans
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="border-t border-border bg-background py-8 px-5 sm:px-6">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <SystemLogo size={20} />
            <span className="font-semibold text-foreground">Kinetic</span>
            <span>· 1 Focus + 5 Routines · ±10% Trajectory Engine</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link to="/privacy" className="hover:text-foreground transition-colors">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-foreground transition-colors">
              Terms
            </Link>
            <Link to="/cookies" className="hover:text-foreground transition-colors">
              Cookie &amp; Hybrid Storage
            </Link>
            <Link to="/refund-policy" className="hover:text-foreground transition-colors">
              Refund Policy
            </Link>
            <Link to="/account-deletion" className="hover:text-foreground transition-colors">
              Account Deletion
            </Link>
            <a
              href="mailto:kineticusersupport@gmail.com"
              className="hover:text-foreground transition-colors"
            >
              Support
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

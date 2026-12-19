import { useState, useEffect, useRef } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowLeft,
  Sun,
  Moon,
  Monitor,
  Target,
  ShieldCheck,
  Layers,
  KeyRound,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { z } from "zod";
import { useAuth } from "@/hooks/useAuth";
import { useSoundEffects } from "@/hooks/useSoundEffects";
import { useThemeContext } from "@/providers/ThemeProvider";
import { signInWithSocial } from "@/services/authDeepLinkService";
import { generateSecurePassword } from "@/lib/passwordGenerator";
import { isCapacitorNative } from "@/services/otaUpdateService";
import { useSafeReducedMotion } from "@/lib/useSafeReducedMotion";
import {
  AuthRateLimitAction,
  getClientAuthLockoutSeconds,
  validateHumanSubmission,
} from "@/lib/authRateLimit";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/hooks/use-toast";
import { SystemLogo } from "@/components/branding/Logo";
import { TrajectoryPreview } from "@/components/auth/TrajectoryPreview";
import { AtomDemo } from "@/components/ui/loading-screen";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { cn } from "@/lib/utils";

const emailSchema = z.string().email("Please enter a valid email address");
const passwordSchema = z.string().min(6, "Password must be at least 6 characters");
const usernameSchema = z
  .string()
  .trim()
  .min(2, "Name must be at least 2 characters")
  .max(20, "Name must be 20 characters or less");

type AuthMode = "welcome" | "signin" | "signup" | "reset";

interface FieldErrors {
  username?: string;
  email?: string;
  password?: string;
  legal?: string;
}

interface PendingOnboardingSummary {
  signatureName: string;
  hasPlan: boolean;
}

function readPendingOnboarding(): PendingOnboardingSummary {
  try {
    const raw = localStorage.getItem("kinetic_pending_onboarding");
    if (!raw) return { signatureName: "", hasPlan: false };
    const parsed = JSON.parse(raw);
    const signatureName =
      parsed && typeof parsed.signatureName === "string"
        ? parsed.signatureName.trim()
        : "";
    const hasPlan = Boolean(
      parsed && (parsed.primaryGoal || signatureName || parsed.timezone),
    );
    return { signatureName, hasPlan };
  } catch {
    return { signatureName: "", hasPlan: false };
  }
}

function formatAuthError(err?: { message: string } | null): string {
  if (!err?.message) return "Authentication could not be completed. Please try again.";
  if (
    err.message.includes("Failed to fetch") ||
    err.message.includes("Network") ||
    err.message.includes("Failed to connect")
  ) {
    return "Cannot reach the server. Please check your internet connection or mobile data.";
  }
  if (err.message.includes("already registered")) {
    return "This email is already registered.";
  }
  if (err.message.includes("Invalid login") || err.message.includes("invalid_grant")) {
    return "Invalid email or password.";
  }
  return err.message;
}

const VALUE_PILLARS = [
  {
    icon: Target,
    title: "1 Focus + up to 5 Routines",
    detail: "Clear daily limits remove backlog guilt.",
  },
  {
    icon: ShieldCheck,
    title: "±10% Safety Buffer",
    detail: "9 flex days absorb off-days without a reset.",
  },
  {
    icon: Layers,
    title: "Hybrid Storage",
    detail: "Zero ad trackers. Fast browser cache + HTTPS cloud sync.",
  },
] as const;

const INPUT_CLASS =
  "pl-10 h-12 rounded-2xl border border-input bg-background/90 dark:bg-muted/30 text-sm text-foreground placeholder:text-muted-foreground shadow-2xs transition-[border-color,box-shadow,background-color] focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0";

const Auth = () => {
  const [searchParams] = useSearchParams();
  const queryMode = searchParams.get("mode");
  const prefersReduced = useSafeReducedMotion();

  const resolveInitialMode = (): AuthMode => {
    if (queryMode === "signin" || queryMode === "login") return "signin";
    if (queryMode === "signup") return "signup";
    if (queryMode === "reset") return "reset";
    return "welcome";
  };

  const [pendingInfo] = useState<PendingOnboardingSummary>(() => readPendingOnboarding());
  const [mode, setMode] = useState<AuthMode>(resolveInitialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState(pendingInfo.signatureName);
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const formOpenedAtRef = useRef<number>(Date.now());

  const { signIn, signUp, resetPassword, user, loading: authLoading } = useAuth();
  const { mode: themeMode, setMode: setThemeMode } = useThemeContext();
  const { playClick, playQuestComplete, playError } = useSoundEffects();
  const navigate = useNavigate();

  const activeRateLimitAction: AuthRateLimitAction | null =
    mode === "signin" || mode === "signup" || mode === "reset" ? mode : null;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setFieldErrors({});
    setFormError(null);
    setHoneypot("");
    formOpenedAtRef.current = Date.now();
  };

  useEffect(() => {
    if (!activeRateLimitAction) {
      setCooldownSeconds(0);
      return;
    }
    const syncCooldown = () => {
      setCooldownSeconds(getClientAuthLockoutSeconds(activeRateLimitAction));
    };
    syncCooldown();
    const timer = window.setInterval(syncCooldown, 1000);
    return () => window.clearInterval(timer);
  }, [activeRateLimitAction]);

  useEffect(() => {
    const q = searchParams.get("mode");
    if (q === "signin" || q === "login") switchMode("signin");
    else if (q === "signup") switchMode("signup");
    else if (q === "reset") switchMode("reset");
  }, [searchParams]);

  useEffect(() => {
    if (!authLoading && user) navigate("/");
  }, [user, authLoading, navigate]);

  const validateInputs = (): boolean => {
    const nextErrors: FieldErrors = {};

    const emailResult = emailSchema.safeParse(email);
    if (!emailResult.success) {
      nextErrors.email = emailResult.error.errors[0].message;
    }

    if (mode !== "reset") {
      const passwordResult = passwordSchema.safeParse(password);
      if (!passwordResult.success) {
        nextErrors.password = passwordResult.error.errors[0].message;
      }
    }

    if (mode === "signup") {
      const usernameResult = usernameSchema.safeParse(username);
      if (!usernameResult.success) {
        nextErrors.username = usernameResult.error.errors[0].message;
      }
      if (!acceptedLegal) {
        nextErrors.legal = "Please confirm you are 18+ and accept the Terms & Privacy Policy.";
      }
    }

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleGeneratePassword = async () => {
    playClick();
    const generated = generateSecurePassword(16);
    setPassword(generated);
    setShowPassword(true);
    setFieldErrors((prev) => ({ ...prev, password: undefined }));
    try {
      await navigator.clipboard.writeText(generated);
      toast({
        title: "Secure password generated",
        description: "A 16-character password has been generated and copied to your clipboard.",
      });
    } catch {
      toast({
        title: "Secure password generated",
        description: "A 16-character password has been filled into the password field.",
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    playClick();
    setFormError(null);

    if (activeRateLimitAction) {
      const currentCooldown = getClientAuthLockoutSeconds(activeRateLimitAction);
      if (currentCooldown > 0) {
        setCooldownSeconds(currentCooldown);
        playError();
        setFormError(`Too many attempts. Try again in ${currentCooldown}s.`);
        return;
      }
    }

    const humanCheck = validateHumanSubmission({
      honeypotValue: honeypot,
      formOpenedAtMs: formOpenedAtRef.current,
    });
    if (!humanCheck.ok) {
      playError();
      setFormError(
        "reason" in humanCheck && humanCheck.reason === "too_fast"
          ? "Please take a moment before submitting."
          : "Unable to process request. Please try again.",
      );
      return;
    }

    if (!validateInputs()) {
      playError();
      return;
    }

    if (mode === "reset") {
      setLoading(true);
      const { error } = await resetPassword(email);
      setLoading(false);
      setCooldownSeconds(getClientAuthLockoutSeconds("reset"));
      if (error) {
        playError();
        setFormError(formatAuthError(error));
      } else {
        playQuestComplete();
        toast({
          title: "Check your email",
          description: "Password reset instructions have been sent.",
        });
        switchMode("signin");
      }
      return;
    }

    setLoading(true);

    if (mode === "signup") {
      localStorage.removeItem("the-system-game-state");
      localStorage.removeItem("the-system-achievements");
      localStorage.removeItem("pomodoro-state");
      const { error } = await signUp(email, password, username.trim());
      setCooldownSeconds(getClientAuthLockoutSeconds("signup"));
      if (error) {
        playError();
        setFormError(formatAuthError(error));
      } else {
        playQuestComplete();
        toast({ title: "Welcome!", description: "Your account has been created." });
      }
    } else {
      const { error } = await signIn(email, password);
      setCooldownSeconds(getClientAuthLockoutSeconds("signin"));
      if (error) {
        playError();
        setFormError(formatAuthError(error));
      } else {
        playQuestComplete();
        toast({ title: "Welcome back!" });
      }
    }

    setLoading(false);
  };

  if (authLoading) {
    return (
      <div className="min-h-dvh bg-background flex items-center justify-center">
        <AtomDemo />
      </div>
    );
  }

  const isNative = isCapacitorNative();
  const showBackButton = mode !== "welcome" || !isNative;

  return (
    <div className="min-h-dvh w-full bg-background relative overflow-y-auto overflow-x-clip flex flex-col justify-start sm:justify-center p-5 sm:p-6 lg:p-8 pt-[calc(env(safe-area-inset-top,0px)+14px)] pb-[calc(env(safe-area-inset-bottom,0px)+28px)]">
      {/* Subtle Architectural Grid Backdrop */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
        <div
          className="absolute inset-0 opacity-[0.22] dark:opacity-[0.14] text-foreground transition-opacity"
          style={{
            backgroundImage:
              "linear-gradient(currentColor 1.25px, transparent 1.25px), linear-gradient(90deg, currentColor 1.25px, transparent 1.25px)",
            backgroundSize: "40px 40px",
            maskImage:
              "radial-gradient(ellipse at center, currentColor 60%, transparent 100%)",
            WebkitMaskImage:
              "radial-gradient(ellipse at center, currentColor 60%, transparent 100%)",
          }}
        />
      </div>

      <div className="w-full max-w-5xl relative z-10 mx-auto lg:grid lg:grid-cols-12 lg:gap-12 xl:gap-16 lg:items-center">
        {/* ── LEFT PANE: DESKTOP BRAND & LIVE ±10% BUFFER PREVIEW ── */}
        <div className="hidden lg:flex lg:col-span-6 flex-col space-y-6 pr-2 min-w-0">
          <div className="space-y-3.5">
            {!isNative && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => navigate("/")}
                className="-ml-3 min-h-[44px] px-3 rounded-xl text-muted-foreground hover:text-foreground w-fit"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                <span>Back to Overview</span>
              </Button>
            )}

            <div className="flex items-center gap-3.5">
              <div className="p-2.5 rounded-2xl bg-card border border-border/80 shadow-xs">
                <SystemLogo size={32} />
              </div>
              <div>
                <span className="font-semibold text-xl text-foreground block leading-tight">
                  Kinetic
                </span>
                <span className="text-[13px] text-muted-foreground font-medium">
                  Personal Trajectory Engine
                </span>
              </div>
            </div>

            <h1 className="font-bold text-3xl xl:text-4xl text-foreground leading-[1.15] text-balance break-words min-w-0">
              Deterministic momentum.{" "}
              <span className="text-muted-foreground font-medium">Zero noise.</span>
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-md text-pretty">
              One daily focus, up to five habits, and a built-in ±10% safety buffer when
              schedules shift.
            </p>
          </div>

          <TrajectoryPreview />

          <div className="flex flex-wrap gap-2">
            {VALUE_PILLARS.map((item) => (
              <span
                key={item.title}
                className="px-3.5 py-1.5 rounded-full border border-border bg-card text-[13px] text-muted-foreground shadow-2xs font-medium"
              >
                {item.title}
              </span>
            ))}
          </div>
        </div>

        {/* ── RIGHT PANE: WELCOME ENTRY OR AUTHENTICATION TERMINAL ── */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={prefersReduced ? { duration: 0.01 } : { duration: 0.25, ease: "easeOut" }}
          className="w-full max-w-md lg:max-w-none lg:col-span-6 relative z-10 mx-auto min-w-0"
        >
          {/* Top Control Bar */}
          <div className="flex items-center justify-between mb-3.5 px-0.5 min-h-[44px]">
            {showBackButton ? (
              mode !== "welcome" ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    playClick();
                    switchMode(mode === "reset" ? "signin" : "welcome");
                  }}
                  className="-ml-2 min-h-[44px] px-3 rounded-xl text-muted-foreground hover:text-foreground whitespace-nowrap"
                >
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  <span>{mode === "reset" ? "Back to Log In" : "Back"}</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate("/")}
                  className="lg:hidden -ml-2 min-h-[44px] px-3 rounded-xl text-muted-foreground hover:text-foreground whitespace-nowrap"
                >
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  <span>Back to Overview</span>
                </Button>
              )
            ) : null}

            {/* Unified Spring-Sliding Theme Switcher */}
            <div
              role="group"
              aria-label="Color theme"
              className="inline-flex items-center gap-0.5 p-1 rounded-2xl bg-card/90 dark:bg-card/85 border border-border backdrop-blur-md shadow-xs ml-auto"
            >
              {(
                [
                  { id: "light", label: "Light palette", icon: Sun },
                  { id: "dark", label: "Dark palette", icon: Moon },
                  { id: "system", label: "Auto palette", icon: Monitor },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = themeMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setThemeMode(id)}
                    aria-label={label}
                    aria-pressed={active}
                    title={label}
                    className={cn(
                      "relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[13px] transition-colors cursor-pointer active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "text-background"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {active && (
                      <motion.div
                        layoutId="auth-theme-pill"
                        className="absolute inset-0 rounded-xl bg-foreground shadow-xs"
                        transition={prefersReduced ? { duration: 0.01 } : TIS_SPRINGS.snap}
                      />
                    )}
                    <Icon className="size-3.5 relative z-10" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main Card Surface — Hairline Woodsmoke Card */}
          <div className="w-full milled-slab rounded-[20px] border border-border bg-card overflow-hidden">
            {mode === "welcome" ? (
              /* ── 1. WELCOME ENTRY ── */
              <div className="p-6 sm:p-8 space-y-6">
                <div className="flex flex-col items-center text-center space-y-2.5">
                  <div className="lg:hidden flex flex-col items-center space-y-1.5">
                    <div className="p-2.5 rounded-[12px] bg-muted border border-border">
                      <SystemLogo size={38} />
                    </div>
                    <span className="font-semibold text-[15px] text-foreground block">Kinetic</span>
                  </div>

                  <h2 className="font-bold text-[20px] text-foreground leading-snug text-balance">
                    Deterministic momentum.{" "}
                    <span className="text-muted-foreground font-normal">Zero noise.</span>
                  </h2>
                  <p className="text-[13px] sm:text-[15px] text-muted-foreground leading-relaxed max-w-xs mx-auto text-pretty">
                    One focus, up to five daily routines, and a ±10% buffer so off-days never erase
                    your progress.
                  </p>
                </div>

                {/* 3 Value Pillars with Tangerine Accents */}
                <div className="divide-y divide-border/50 border-y border-border/50">
                  {VALUE_PILLARS.map(({ icon: Icon, title, detail }) => (
                    <div key={title} className="flex items-center gap-3.5 py-3">
                      <div className="size-9 rounded-[12px] bg-primary/10 flex items-center justify-center shrink-0">
                        <Icon className="size-4 text-kinetic-ink" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-[13px] sm:text-sm text-foreground leading-tight">
                          {title}
                        </h3>
                        <p className="text-[13px] text-muted-foreground mt-0.5 leading-snug text-pretty">
                          {detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2.5 pt-1">
                  <Button
                    type="button"
                    size="lg"
                    onClick={() => {
                      playClick();
                      navigate("/onboarding");
                    }}
                    className="w-full min-h-[48px] rounded-[12px] text-[15px] font-semibold whitespace-nowrap"
                  >
                    Get Started
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => {
                      playClick();
                      switchMode("signin");
                    }}
                    className="w-full min-h-[48px] rounded-[12px] text-[15px] font-medium whitespace-nowrap"
                  >
                    Log in to existing account
                  </Button>
                </div>
              </div>
            ) : (
              /* ── 2. CREDENTIAL AUTHENTICATION TERMINAL ── */
              <>
                <div className="px-6 py-5 text-center bg-muted/40 border-b border-border space-y-1.5">
                  <div className="flex flex-col items-center justify-center mb-1.5 lg:hidden">
                    <div className="p-2 rounded-[12px] bg-muted border border-border mb-1.5">
                      <SystemLogo size={30} />
                    </div>
                    <span className="font-semibold text-[15px] text-foreground block">Kinetic</span>
                  </div>

                  <h2 className="font-bold text-lg sm:text-xl text-foreground text-balance">
                    {mode === "signin"
                      ? "Welcome Back"
                      : mode === "signup"
                        ? pendingInfo.hasPlan
                          ? "Save your 90-day plan"
                          : "Create Account"
                        : "Reset Password"}
                  </h2>
                  <p className="text-[13px] text-muted-foreground text-pretty">
                    {mode === "signin"
                      ? "Sign in to continue your personal progress."
                      : mode === "signup"
                        ? "Sync your focus and daily routines securely."
                        : "Enter your email for password reset instructions."}
                  </p>

                  {mode === "signup" && pendingInfo.hasPlan && (
                    <div
                      role="status"
                      className="inline-flex items-center gap-1.5 rounded-full bg-kinetic/12 px-3 py-1 text-[13px] font-medium text-kinetic-ink whitespace-nowrap"
                    >
                      <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
                      <span>Plan calibrated, save to begin</span>
                    </div>
                  )}
                </div>

                {/* Unified Segmented Mode Switcher */}
                {mode !== "reset" && (
                  <div className="px-5 py-2.5 border-b border-border/80 bg-muted/20">
                    <div
                      role="tablist"
                      aria-label="Authentication mode"
                      className="flex p-1 gap-1 rounded-2xl bg-muted/60 border border-border/80"
                    >
                      {(["signin", "signup"] as const).map((m) => {
                        const active = mode === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => {
                              playClick();
                              switchMode(m);
                            }}
                            className={cn(
                              "flex-1 min-h-[44px] px-3 rounded-[12px] text-[13px] font-medium transition-colors relative cursor-pointer active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              active
                                ? "text-foreground font-semibold"
                                : "text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {active && (
                              <motion.div
                                layoutId="auth-tab"
                                className="absolute inset-0 rounded-[12px] bg-card"
                                transition={
                                  prefersReduced ? { duration: 0.01 } : TIS_SPRINGS.snap
                                }
                              />
                            )}
                            <span className="relative z-10">
                              {m === "signin" ? "Log In" : "Create Account"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
                  {/* Bot honeypot field — kept invisible and out of keyboard order */}
                  <div className="sr-only" aria-hidden="true">
                    <label htmlFor="auth-company-website">Website</label>
                    <input
                      id="auth-company-website"
                      name="website"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={honeypot}
                      onChange={(e) => setHoneypot(e.target.value)}
                    />
                  </div>
                  {/* Inline Auth / Network Error Banner */}
                  {formError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-[12px] border border-foreground/30 bg-muted/70 px-4 py-3 text-[13px] font-medium text-foreground"
                    >
                      <AlertCircle className="size-4 shrink-0 mt-0.5 text-foreground" aria-hidden="true" />
                      <span className="leading-snug text-pretty">{formError}</span>
                    </div>
                  )}

                  {/* Google OAuth */}
                  {mode !== "reset" && (
                    <div className="space-y-3">
                      <div>
                        <Button
                          type="button"
                          variant="outline"
                          loading={googleLoading}
                          disabled={loading || googleLoading}
                          className="w-full min-h-[48px] rounded-[12px] border-border/80 bg-card hover:bg-muted/60 text-foreground whitespace-nowrap"
                          onClick={async () => {
                            playClick();
                            setFormError(null);
                            setGoogleLoading(true);
                            const result = await signInWithSocial("google", () =>
                              setGoogleLoading(false),
                            );
                            if (result.cancelled) {
                              setGoogleLoading(false);
                              return;
                            }
                            if (!result.success) {
                              playError();
                              setFormError(formatAuthError(result.error));
                              setGoogleLoading(false);
                            }
                          }}
                        >
                          {!googleLoading && (
                            <svg width={16} height={16} className="size-4 mr-1 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                              <path
                                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                                fill="#4285F4"
                              />
                              <path
                                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                                fill="#34A853"
                              />
                              <path
                                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                                fill="#FBBC05"
                              />
                              <path
                                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                                fill="#EA4335"
                              />
                            </svg>
                          )}
                          <span>Continue with Google</span>
                        </Button>
                        <p className="mt-2.5 text-[13px] text-muted-foreground text-center leading-snug text-pretty">
                          By continuing with Google, you confirm you are 18+ and accept the{" "}
                          <Link
                            to="/terms"
                            className="text-foreground underline underline-offset-2"
                          >
                            Terms
                          </Link>{" "}
                          and{" "}
                          <Link
                            to="/privacy"
                            className="text-foreground underline underline-offset-2"
                          >
                            Privacy Policy
                          </Link>
                          .
                        </p>
                      </div>

                      <div className="flex items-center gap-3 py-1">
                        <span className="h-px flex-1 bg-border" aria-hidden="true" />
                        <span className="text-[13px] text-muted-foreground font-medium">
                          or with email
                        </span>
                        <span className="h-px flex-1 bg-border" aria-hidden="true" />
                      </div>
                    </div>
                  )}

                  {/* Name Field (Sign Up) */}
                  <AnimatePresence initial={false}>
                    {mode === "signup" && (
                      <motion.div
                        key="username"
                        initial={prefersReduced ? false : { opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                        transition={prefersReduced ? { duration: 0.01 } : { duration: 0.16 }}
                        className="space-y-1.5 isolate"
                      >
                        <Label htmlFor="username" className="text-[13px] font-medium text-foreground">
                          Your Name
                        </Label>
                        <div className="relative">
                          <User
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none"
                            aria-hidden="true"
                          />
                          <Input
                            id="username"
                            name="username"
                            type="text"
                            autoComplete="name"
                            spellCheck={false}
                            value={username}
                            aria-invalid={Boolean(fieldErrors.username)}
                            aria-describedby={fieldErrors.username ? "username-error" : undefined}
                            onChange={(e) => {
                              setUsername(e.target.value);
                              if (fieldErrors.username) {
                                setFieldErrors((prev) => ({ ...prev, username: undefined }));
                              }
                            }}
                            placeholder="Enter your name"
                            maxLength={20}
                            className={cn(
                              INPUT_CLASS,
                              fieldErrors.username &&
                                "border-foreground/60 ring-1 ring-foreground/20 focus-visible:border-foreground focus-visible:ring-ring",
                            )}
                          />
                        </div>
                        {fieldErrors.username && (
                          <p id="username-error" role="alert" className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
                            <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                            <span>{fieldErrors.username}</span>
                          </p>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Email Field */}
                  <div className="space-y-1.5">
                    <Label htmlFor="email" className="text-[13px] font-medium text-foreground">
                      Email
                    </Label>
                    <div className="relative">
                      <Mail
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none"
                        aria-hidden="true"
                      />
                      <Input
                        id="email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        spellCheck={false}
                        inputMode="email"
                        value={email}
                        aria-invalid={Boolean(fieldErrors.email)}
                        aria-describedby={fieldErrors.email ? "email-error" : undefined}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (fieldErrors.email) {
                            setFieldErrors((prev) => ({ ...prev, email: undefined }));
                          }
                        }}
                        placeholder="you@example.com"
                        className={cn(
                          INPUT_CLASS,
                          fieldErrors.email &&
                            "border-foreground/60 ring-1 ring-foreground/20 focus-visible:border-foreground focus-visible:ring-ring",
                        )}
                      />
                    </div>
                    {fieldErrors.email && (
                      <p id="email-error" role="alert" className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
                        <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>{fieldErrors.email}</span>
                      </p>
                    )}
                  </div>

                  {/* Password Field */}
                  {mode !== "reset" && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="password" className="text-[13px] font-medium text-foreground">
                          Password
                        </Label>
                        {mode === "signup" && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={handleGeneratePassword}
                            title="Generate a strong random password"
                            className="h-auto min-h-[44px] px-2.5 py-1 -mr-2 rounded-[12px] text-[13px] text-kinetic-ink hover:bg-muted whitespace-nowrap"
                          >
                            <KeyRound className="size-3.5" aria-hidden="true" />
                            <span>Generate password</span>
                          </Button>
                        )}
                        {mode === "signin" && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              playClick();
                              switchMode("reset");
                            }}
                            className="h-auto min-h-[44px] px-2.5 py-1 -mr-2 rounded-[12px] text-[13px] text-kinetic-ink hover:bg-muted whitespace-nowrap"
                          >
                            Forgot password?
                          </Button>
                        )}
                      </div>
                      <div className="relative">
                        <Lock
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none"
                          aria-hidden="true"
                        />
                        <Input
                          id="password"
                          name="password"
                          type={showPassword ? "text" : "password"}
                          autoComplete={mode === "signup" ? "new-password" : "current-password"}
                          value={password}
                          aria-invalid={Boolean(fieldErrors.password)}
                          aria-describedby={fieldErrors.password ? "password-error" : undefined}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (fieldErrors.password) {
                              setFieldErrors((prev) => ({ ...prev, password: undefined }));
                            }
                          }}
                          placeholder="••••••••"
                          className={cn(
                            INPUT_CLASS,
                            "pr-12",
                            fieldErrors.password &&
                              "border-foreground/60 ring-1 ring-foreground/20 focus-visible:border-foreground focus-visible:ring-ring",
                          )}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute right-0.5 top-1/2 -translate-y-1/2 size-11 min-h-[44px] min-w-[44px] flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer rounded-xl active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {showPassword ? (
                            <EyeOff className="size-4" aria-hidden="true" />
                          ) : (
                            <Eye className="size-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {fieldErrors.password && (
                        <p id="password-error" role="alert" className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
                          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.password}</span>
                        </p>
                      )}
                    </div>
                  )}

                  {/* Legal Consent Checkbox (Sign Up) */}
                  {mode === "signup" && (
                    <div className="space-y-1 pt-0.5">
                      <div className="flex items-start gap-2.5">
                        <Checkbox
                          id="signup-legal-consent"
                          checked={acceptedLegal}
                          onCheckedChange={(checked) => {
                            const next = checked === true;
                            setAcceptedLegal(next);
                            if (next && fieldErrors.legal) {
                              setFieldErrors((prev) => ({ ...prev, legal: undefined }));
                            }
                          }}
                          className="mt-0.5 size-4.5 shrink-0 rounded-md"
                        />
                        <Label
                          htmlFor="signup-legal-consent"
                          className="text-[13px] text-muted-foreground leading-snug font-normal cursor-pointer select-none"
                        >
                          I confirm I am at least <strong>18 years old</strong> and agree to the{" "}
                          <Link
                            to="/terms"
                            className="text-foreground underline underline-offset-2 font-medium"
                          >
                            Terms
                          </Link>{" "}
                          and{" "}
                          <Link
                            to="/privacy"
                            className="text-foreground underline underline-offset-2 font-medium"
                          >
                            Privacy Policy
                          </Link>
                          .
                        </Label>
                      </div>
                      {fieldErrors.legal && (
                        <p role="alert" className="flex items-center gap-1.5 text-[13px] font-medium text-foreground pl-7">
                          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.legal}</span>
                        </p>
                      )}
                    </div>
                  )}

                  <Button
                    type="submit"
                    size="lg"
                    loading={loading}
                    disabled={loading || googleLoading || cooldownSeconds > 0 || (mode === "signup" && !acceptedLegal)}
                    className="w-full min-h-[50px] rounded-[12px] text-sm font-semibold whitespace-nowrap"
                  >
                    {loading
                      ? mode === "signin"
                        ? "Logging in…"
                        : mode === "reset"
                          ? "Sending link…"
                          : "Creating account…"
                      : cooldownSeconds > 0
                        ? `Try again in ${cooldownSeconds}s`
                        : mode === "signin"
                          ? "Log In"
                          : mode === "reset"
                            ? "Send Reset Link"
                            : "Create Account"}
                  </Button>
                </form>
              </>
            )}
          </div>

          <div className="text-center text-[13px] text-muted-foreground mt-5 space-y-1.5">
            <p className="text-pretty">A quiet operating system for deliberate growth.</p>
            <nav
              aria-label="Legal links"
              className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[13px]"
            >
              <Link to="/privacy" className="hover:text-foreground underline underline-offset-2">
                Privacy
              </Link>
              <span aria-hidden="true">·</span>
              <Link to="/terms" className="hover:text-foreground underline underline-offset-2">
                Terms
              </Link>
              <span aria-hidden="true">·</span>
              <Link to="/cookies" className="hover:text-foreground underline underline-offset-2">
                Cookies
              </Link>
              <span aria-hidden="true">·</span>
              <Link
                to="/account-deletion"
                className="hover:text-foreground underline underline-offset-2"
              >
                Delete Account Info
              </Link>
            </nav>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default Auth;

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSafeReducedMotion } from "@/lib/useSafeReducedMotion";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";
import type { Quest } from "@/types/quest";

const TOUR_SEEN_PREFIX = "kinetic:tour:seen:";
const TOUR_PENDING_PREFIX = "kinetic:tour:pending:";

function readStorage(key: string): string | null {
  try {
    return typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

function removeStorage(key: string): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors.
  }
}

export function markAppTourPending(userId?: string): void {
  if (!userId) return;
  removeStorage(`${TOUR_SEEN_PREFIX}${userId}`);
  writeStorage(`${TOUR_PENDING_PREFIX}${userId}`, "1");
}

interface TourStep {
  id: string;
  target: string;
  title: string;
  body: string;
  requiresRoutinesTab?: boolean;
}

interface AppTourProps {
  userId?: string;
  horizonDays: number;
  bufferDaysTotal: number;
  focusTitle?: string | null;
  focusCompletedToday?: boolean;
  routineCount: number;
  hasAnyProgress?: boolean;
  onEnsureRoutinesTab?: () => void;
}

/**
 * Functional, psychology-ordered first-sign-in guide.
 * Ordered strictly around the questions in a new user's mind right after setup:
 * 1. "If I miss a day, do I start over?" -> Goal Dial & built-in flex days
 * 2. "What do I actually need to do today?" -> Today's 1 Focus & Slide to complete
 * 3. "What if today gets too full for routines?" -> Routines & Rescheduling
 * 4. "How do I know if I'm actually on track?" -> Pace curve & projected date
 * 5. "Will it nag me when life slips?" -> Guide & calm rebalancing
 */
export function AppTour({
  userId,
  horizonDays,
  bufferDaysTotal,
  focusTitle,
  focusCompletedToday = false,
  routineCount,
  hasAnyProgress = false,
  onEnsureRoutinesTab,
}: AppTourProps) {
  const prefersReduced = useSafeReducedMotion();
  const [stepIndex, setStepIndex] = useState<number | null>(null);
  const highlightedElRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !userId || (import.meta.env.DEV && userId === "dev-mock-user")) return;
    if (import.meta.env.DEV && new URLSearchParams(window.location.search).has("dev_preview")) return;

    const pending = readStorage(`${TOUR_PENDING_PREFIX}${userId}`) === "1";
    const seen = readStorage(`${TOUR_SEEN_PREFIX}${userId}`) === "1";

    if (pending || (!seen && !hasAnyProgress)) {
      setStepIndex(0);
    }
  }, [userId, hasAnyProgress]);

  const steps: TourStep[] = [
    {
      id: "flex-safety",
      target: "goal-dial",
      title: "Miss a day? You don't start over.",
      body: `Your ${horizonDays}-day plan includes ${bufferDaysTotal} extra days, so taking a day off never resets your goal.`,
    },
    {
      id: "todays-job",
      target: "focus-card",
      title: focusCompletedToday ? "Today's Focus is already done." : "Your one job today",
      body: focusCompletedToday
        ? "Nice start — completing your main Focus task alone keeps you on pace for today."
        : focusTitle
          ? `Finish "${focusTitle}" and slide the bar right to log it. That alone keeps your finish date steady.`
          : "Pick one clear Focus here and slide the bar right when it's done. That alone keeps your finish date steady.",
    },
    {
      id: "routines-flex",
      target: "routines-section",
      requiresRoutinesTab: true,
      title: "What if today gets too full?",
      body:
        routineCount > 0
          ? "Check off small routines here, or tap the clock icon to push one to tomorrow, the weekend, or next week."
          : "You kept routines empty for now. Whenever you want up to 5 small daily habits, pick one here.",
    },
    {
      id: "pace-check",
      target: "nav-pace",
      title: "Am I actually on track?",
      body: "Open Pace anytime to see your progress graph, extra days left, and finish date.",
    },
    {
      id: "guide-help",
      target: "nav-guide",
      title: "No streak guilt or nagging",
      body: "When life gets busy, Guide spots what changed and helps adjust your schedule in one tap.",
    },
  ];

  const clearHighlight = () => {
    if (highlightedElRef.current) {
      highlightedElRef.current.removeAttribute("data-tour-highlighted");
      highlightedElRef.current = null;
    }
  };

  useEffect(() => {
    clearHighlight();
    if (stepIndex === null) return;
    const current = steps[stepIndex];
    if (!current) return;

    if (current.requiresRoutinesTab) {
      onEnsureRoutinesTab?.();
    }

    const timer = window.setTimeout(() => {
      const candidates = Array.from(
        document.querySelectorAll<HTMLElement>(`[data-tour="${current.target}"]`),
      );
      const visibleTarget =
        candidates.find((el) => el.offsetParent !== null) ?? candidates[0] ?? null;
      if (visibleTarget) {
        visibleTarget.setAttribute("data-tour-highlighted", "true");
        highlightedElRef.current = visibleTarget;
        visibleTarget.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth", block: "center" });
      }
    }, current.requiresRoutinesTab ? 220 : 60);

    return () => {
      window.clearTimeout(timer);
      clearHighlight();
    };
  }, [stepIndex, prefersReduced]);

  const dismiss = (completed = false) => {
    clearHighlight();
    if (userId) {
      writeStorage(`${TOUR_SEEN_PREFIX}${userId}`, "1");
      removeStorage(`${TOUR_PENDING_PREFIX}${userId}`);
    }
    if (completed) {
      triggerHaptic("success");
      soundEngine.playConfirmation();
    } else {
      triggerHaptic("light");
      soundEngine.playTap();
    }
    setStepIndex(null);
  };

  useEffect(() => {
    if (stepIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        dismiss(false);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (stepIndex >= steps.length - 1) {
          dismiss(true);
        } else {
          soundEngine.playNavigation();
          setStepIndex((s) => (s !== null ? Math.min(steps.length - 1, s + 1) : 0));
        }
      } else if (e.key === "ArrowLeft" && stepIndex > 0) {
        e.preventDefault();
        soundEngine.playNavigation();
        setStepIndex((s) => (s !== null ? Math.max(0, s - 1) : 0));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [stepIndex]);

  if (stepIndex === null) return null;
  const current = steps[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;

  return (
    <AnimatePresence>
      <motion.aside
        key={current.id}
        role="dialog"
        aria-label={`Quick guide, step ${stepIndex + 1} of ${steps.length}`}
        initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
        transition={prefersReduced ? { duration: 0.01 } : TIS_SPRINGS.settle}
        className="fixed inset-x-4 bottom-[calc(84px+env(safe-area-inset-bottom,0px))] sm:inset-x-auto sm:right-6 sm:bottom-6 z-50 mx-auto sm:mx-0 w-auto max-w-sm rounded-[20px] border border-border bg-card shadow-elevated p-5 space-y-3"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 text-[16px] font-semibold text-foreground leading-snug pt-0.5 pr-2">
            {current.title}
          </h2>
          <button
            type="button"
            onClick={() => dismiss(false)}
            aria-label="Skip guide"
            className="-mr-1.5 -mt-1.5 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[12px] text-muted-foreground hover:bg-muted hover:text-foreground active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0 cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-[13px] text-muted-foreground leading-relaxed text-pretty text-left">
          {current.body}
        </p>

        <div className="pt-1 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {steps.map((s, i) => (
              <span
                key={s.id}
                className={
                  i === stepIndex
                    ? "h-1.5 w-4 rounded-full bg-primary transition-all duration-150"
                    : "size-1.5 rounded-full bg-muted"
                }
              />
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isFirst && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  triggerHaptic.light();
                  soundEngine.playNavigation();
                  setStepIndex((s) => (s !== null ? Math.max(0, s - 1) : 0));
                }}
                aria-label="Previous tip"
                className="min-h-[44px] px-3.5 rounded-[12px] text-[13px] font-medium whitespace-nowrap"
              >
                <ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Back</span>
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (isLast) {
                  dismiss(true);
                } else {
                  triggerHaptic.light();
                  soundEngine.playNavigation();
                  setStepIndex((s) => (s !== null ? s + 1 : 0));
                }
              }}
              className="min-h-[44px] px-4 rounded-[12px] text-[13px] font-semibold bg-primary hover:bg-primary-hover text-primary-foreground active:scale-[0.98] whitespace-nowrap"
            >
              <span>{isLast ? "Let's begin" : "Next"}</span>
              {!isLast && <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />}
            </Button>
          </div>
        </div>
      </motion.aside>
    </AnimatePresence>
  );
}

export function hasAnyCompletedOrActiveProgress(quests: Quest[]): boolean {
  return quests.some((q) => Boolean(q.completed || q.failed));
}

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { ArrowRight, Check, ChevronRight, CircleDot, Loader2, Lock, Pencil, Target } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Quest } from "@/types/quest";
import { PRIORITY_BADGE_CLASSES } from "@/lib/priority";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";
import { TIS_SPRINGS, TIS_EASINGS } from "@/lib/motion-tokens";
import { cn } from "@/lib/utils";

interface PrimaryActionPanelProps {
  quest?: Quest;
  completing?: boolean;
  onComplete: () => void;
  onChooseQuest: () => void;
  onEdit?: (quest: Quest) => void;
  completedGoalQuests?: number;
  horizonDays?: number;
}

export function PrimaryActionPanel({
  quest,
  completing,
  onComplete,
  onChooseQuest,
  onEdit,
  completedGoalQuests = 0,
  horizonDays = 90,
}: PrimaryActionPanelProps) {
  const shouldReduceMotion = useReducedMotion();
  const [completionStage, setCompletionStage] = useState<"idle" | "complete">("idle");

  const handleActionComplete = () => {
    if (completing || completionStage !== "idle") return;
    if (shouldReduceMotion) {
      onComplete();
      return;
    }
    setCompletionStage("complete");
    setTimeout(() => {
      onComplete();
    }, 180);
  };

  if (!quest) {
    return (
      <section className="rounded-[20px] border border-dashed border-border p-5 sm:p-7" aria-labelledby="focus-heading">
        <h2 id="focus-heading" className="text-[20px] font-semibold tracking-tight text-foreground">
          Begin with one meaningful action.
        </h2>
        <p className="mt-2 max-w-xl text-[15px] text-muted-foreground">
          Your next commitment starts here.
        </p>
        <Button className="mt-6 min-h-[44px] px-5 py-2.5 rounded-[12px] bg-primary hover:bg-primary-hover text-primary-foreground font-medium tracking-tight transition-colors duration-150 active:scale-[0.98]" onClick={onChooseQuest}>
          Set Today&apos;s Focus <ChevronRight className="size-4 ml-1.5" aria-hidden="true" />
        </Button>
      </section>
    );
  }

  const isComplete = completionStage === "complete";

  return (
    <motion.section
      layout
      initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
      animate={
        isComplete && !shouldReduceMotion
          ? {
              scale: 0.98,
              y: -4,
              opacity: 0,
              transition: {
                duration: 0.18,
                ease: TIS_EASINGS.exitDecel,
              },
            }
          : { scale: 1, opacity: 1, y: 0 }
      }
      exit={
        shouldReduceMotion
          ? { opacity: 0 }
          : {
              scale: 0.98,
              y: -4,
              opacity: 0,
              transition: { duration: 0.18, ease: TIS_EASINGS.exitDecel },
            }
      }
      transition={{
        layout: TIS_SPRINGS.settle,
      }}
      className={cn(
        "relative isolate overflow-hidden rounded-[20px] glass-hero p-5 sm:p-7 transition-colors duration-150",
        isComplete && "bg-primary/10 border-primary/40"
      )}
      aria-labelledby="focus-heading"
    >

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[12px] font-mono font-medium text-muted-foreground">
          <Lock className="size-3 shrink-0" aria-hidden="true" />
          <span>Locked{quest.timeFrame ? ` · ${quest.timeFrame}` : ""}</span>
        </div>
        {onEdit && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              onEdit(quest);
            }}
            disabled={completing}
            aria-label={`Edit focus "${quest.title}"`}
            title="Edit task"
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] -my-2 -mr-2 rounded-[12px] text-muted-foreground hover:text-foreground transition-colors active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Pencil className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <h2
            id="focus-heading"
            className={cn(
              "text-xl sm:text-2xl font-semibold tracking-tight text-foreground transition-colors line-clamp-3 break-words leading-snug",
              completionStage !== "idle" && "line-through text-muted-foreground",
            )}
          >
            {quest.title}
          </h2>

          {quest.linkedToGoal ? (
            <div className="mt-2.5 flex items-start gap-1.5 text-[13px] text-muted-foreground">
              <Target className="size-3.5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed break-words">
                Step <strong className="text-foreground font-semibold font-mono">{completedGoalQuests + 1}</strong> of {horizonDays} toward{" "}
                <strong className="text-foreground font-medium">{quest.goalName || "North Star"}</strong>
              </p>
            </div>
          ) : (
            <p className="mt-2 text-[13px] sm:text-sm text-muted-foreground">
              One clear step is enough. Start here.
            </p>
          )}
        </div>

        <div className="w-full sm:w-auto sm:shrink-0 mt-1 sm:mt-0">
          <SwipeToComplete
            key={quest.id}
            completing={Boolean(completing)}
            onComplete={handleActionComplete}
            linkedToGoal={Boolean(quest.linkedToGoal)}
            stepNumber={completedGoalQuests + 1}
            totalSteps={horizonDays}
          />
          <p className="text-[13px] text-muted-foreground text-center sm:text-right mt-1.5 sm:mt-1">
            Slide to lock in milestone
          </p>
        </div>
      </div>
    </motion.section>
  );
}

interface SwipeToCompleteProps {
  completing: boolean;
  onComplete: () => void;
  linkedToGoal?: boolean;
  stepNumber?: number;
  totalSteps?: number;
  accentHandle?: boolean;
  flatTrack?: boolean;
  large?: boolean;
  surfaceOnBackground?: boolean;
  className?: string;
}

export function SwipeToComplete({
  completing,
  onComplete,
  linkedToGoal = false,
  stepNumber,
  totalSteps = 90,
  accentHandle = false,
  flatTrack = false,
  large = false,
  surfaceOnBackground = false,
  className,
}: SwipeToCompleteProps) {
  const shouldReduceMotion = useReducedMotion();
  const trackRef = useRef<HTMLButtonElement>(null);
  const handleRef = useRef<HTMLSpanElement>(null);
  const wavefrontRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const dragXRef = useRef(0);
  const dragMetricsRef = useRef({ left: 0, max: 0, pointerOffset: 20 });
  const hasCrossedThresholdRef = useRef(false);
  const samplesRef = useRef<Array<{ x: number; time: number }>>([]);
  const activePointerIdRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const completeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSubmittingRef = useRef(false);

  const [thresholdMet, setThresholdMet] = useState(false);
  const [isDone, setIsDone] = useState(false);

  const HANDLE_SIZE = large ? 48 : 40;
  const THRESHOLD = 0.65;

  const measureMaxDrag = () => Math.max(0, (trackRef.current?.clientWidth ?? 0) - HANDLE_SIZE - 8);

  const updateDOMPosition = useCallback((x: number, maxOverride?: number, activeDrag?: boolean) => {
    const max = maxOverride ?? measureMaxDrag();
    const clampedX = Math.max(0, Math.min(max, x));
    const progress = max > 0 ? clampedX / max : 0;

    if (handleRef.current) {
      const scale = activeDrag ? 1.04 : 1;
      handleRef.current.style.transform = `translate3d(${clampedX}px, -50%, 0) scale(${scale})`;
    }
    if (wavefrontRef.current) {
      const fillOffsetX = clampedX - max;
      wavefrontRef.current.style.transform = `translate3d(${fillOffsetX}px, 0, 0)`;
      wavefrontRef.current.style.opacity = clampedX > 0.5 ? String(Math.min(1, 0.25 + progress * 0.9)) : "0";
    }
    if (promptRef.current) {
      // Smoothly erase & fade prompt right ahead of the sliding puck without CSS mask repaint stalls
      const promptOpacity = Math.max(0, 1 - progress * 1.48);
      const driftX = clampedX * 0.14;
      promptRef.current.style.opacity = String(promptOpacity);
      promptRef.current.style.transform = `translate3d(${driftX}px, 0, 0)`;
    }
  }, []);

  const animateSettling = useCallback(
    (x0: number, xt: number, v0: number, onSettled?: () => void) => {
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }

      const max = measureMaxDrag();

      if (shouldReduceMotion) {
        updateDOMPosition(xt, max, false);
        dragXRef.current = xt;
        onSettled?.();
        return;
      }

      const startTime = performance.now();
      // Critically damped spring settle (ζ = 0.97, ω0 = 0.025 rad/ms): decisive arrival with zero bounce
      const omega0 = 0.025;
      const zeta = 0.97;
      const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
      const delta = x0 - xt;
      const A = delta;
      const B = (v0 + zeta * omega0 * delta) / omegaD;

      const tick = (now: number) => {
        const t = Math.max(0, now - startTime);
        const decay = Math.exp(-zeta * omega0 * t);
        const cosVal = Math.cos(omegaD * t);
        const sinVal = Math.sin(omegaD * t);

        const pos = xt + decay * (A * cosVal + B * sinVal);
        const vel =
          decay *
          ((-zeta * omega0 * A + omegaD * B) * cosVal +
            (-zeta * omega0 * B - omegaD * A) * sinVal);

        const clampedPos = Math.max(0, Math.min(max, pos));
        updateDOMPosition(clampedPos, max, false);
        dragXRef.current = clampedPos;

        const isNearRest = Math.abs(pos - xt) < 0.35 && Math.abs(vel) < 0.025;
        if ((t > 36 && isNearRest) || t > 380) {
          updateDOMPosition(xt, max, false);
          dragXRef.current = xt;
          rafIdRef.current = null;
          onSettled?.();
        } else {
          rafIdRef.current = requestAnimationFrame(tick);
        }
      };

      rafIdRef.current = requestAnimationFrame(tick);
    },
    [shouldReduceMotion, updateDOMPosition]
  );

  useEffect(() => {
    return () => {
      if (completeTimerRef.current) clearTimeout(completeTimerRef.current);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    };
  }, []);

  useEffect(() => {
    if (!completing && isDone && !isSubmittingRef.current) {
      resetTimerRef.current = setTimeout(() => {
        setIsDone(false);
        setThresholdMet(false);
        hasCrossedThresholdRef.current = false;
        animateSettling(dragXRef.current, 0, 0);
      }, 450);
      return () => {
        if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      };
    }
  }, [completing, isDone, animateSettling]);

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (completing || isDone || isSubmittingRef.current) return;
    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    const rect = trackRef.current?.getBoundingClientRect();
    const max = rect ? Math.max(0, rect.width - HANDLE_SIZE - 8) : measureMaxDrag();
    const currentX = dragXRef.current;

    // Preserve natural finger grab point when grabbing inside the puck so nothing jumps on touch
    const puckLeftOnScreen = (rect?.left ?? 0) + 4 + currentX;
    const pointerOffset =
      rect && e.clientX >= puckLeftOnScreen && e.clientX <= puckLeftOnScreen + HANDLE_SIZE + 8
        ? e.clientX - puckLeftOnScreen
        : HANDLE_SIZE / 2;

    dragMetricsRef.current = {
      left: rect?.left ?? 0,
      max,
      pointerOffset,
    };

    trackRef.current?.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;
    draggingRef.current = true;
    samplesRef.current = [{ x: currentX, time: performance.now() }];
    updateDOMPosition(currentX, max, true);
  };

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (
      !draggingRef.current ||
      e.pointerId !== activePointerIdRef.current ||
      completing ||
      isDone ||
      isSubmittingRef.current
    ) {
      return;
    }
    const { left, max, pointerOffset } = dragMetricsRef.current;
    const x = Math.min(Math.max(e.clientX - left - 4 - pointerOffset, 0), max);
    dragXRef.current = x;

    const now = performance.now();
    samplesRef.current.push({ x, time: now });
    while (samplesRef.current.length > 1 && now - samplesRef.current[0].time > 80) {
      samplesRef.current.shift();
    }

    updateDOMPosition(x, max, true);

    const progress = max > 0 ? x / max : 0;
    if (!hasCrossedThresholdRef.current && progress >= THRESHOLD) {
      hasCrossedThresholdRef.current = true;
      triggerHaptic("selection");
      soundEngine.playDetent();
      setThresholdMet(true);
    } else if (hasCrossedThresholdRef.current && progress < THRESHOLD) {
      hasCrossedThresholdRef.current = false;
      setThresholdMet(false);
    }
  };

  const finishDrag = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;

    if (trackRef.current && activePointerIdRef.current !== null) {
      try {
        trackRef.current.releasePointerCapture(activePointerIdRef.current);
      } catch {
        // Safe no-op
      }
      activePointerIdRef.current = null;
    }

    const { max } = dragMetricsRef.current;
    const currentX = dragXRef.current;
    const progress = max > 0 ? currentX / max : 0;

    const samples = samplesRef.current;
    let velocity = 0;
    if (samples.length >= 2) {
      const oldest = samples[0];
      const newest = samples[samples.length - 1];
      const dt = newest.time - oldest.time;
      if (dt > 4) {
        velocity = (newest.x - oldest.x) / dt;
      }
    }
    const cappedVelocity = Math.max(-2.2, Math.min(2.2, velocity));

    if (progress >= THRESHOLD && !isSubmittingRef.current && !completing && !isDone) {
      executeCompletion(currentX, cappedVelocity, max);
    } else {
      setThresholdMet(false);
      hasCrossedThresholdRef.current = false;
      animateSettling(currentX, 0, cappedVelocity);
    }
  };

  const executeCompletion = (initialX: number, velocity: number, maxOverride?: number) => {
    if (isSubmittingRef.current || completing || isDone) return;
    isSubmittingRef.current = true;
    const max = maxOverride ?? measureMaxDrag();
    setThresholdMet(true);

    // 1. Glide smoothly from release position all the way to the right wall BEFORE locking state in
    animateSettling(initialX, max, velocity, () => {
      // 2. Snap into locked completion precisely when puck touches 100%
      setIsDone(true);
      triggerHaptic("success");
      soundEngine.playLockIn();
      soundEngine.playSuccess();

      // 3. Hold confirmation visible cleanly before lifting the card out (skip delay under reduced motion)
      if (shouldReduceMotion) {
        isSubmittingRef.current = false;
        onComplete();
        return;
      }
      completeTimerRef.current = setTimeout(() => {
        isSubmittingRef.current = false;
        onComplete();
      }, 300);
    });
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0 && !completing && !isDone && !isSubmittingRef.current) {
      executeCompletion(0, 1.0);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (completing || isDone || isSubmittingRef.current) return;
    if (e.key === "Enter" || e.key === " " || e.key === "ArrowRight") {
      e.preventDefault();
      executeCompletion(0, 1.0);
    }
  };

  const handlePointerCancel = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    activePointerIdRef.current = null;
    setThresholdMet(false);
    hasCrossedThresholdRef.current = false;
    animateSettling(dragXRef.current, 0, 0);
  };

  const confirmationMessage =
    linkedToGoal && stepNumber !== undefined
      ? `Step ${stepNumber} of ${totalSteps} confirmed`
      : "Completed";

  return (
    <button
      ref={trackRef}
      type="button"
      disabled={completing || isDone}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handlePointerCancel}
      className={cn(
        "relative isolate flex w-full sm:w-64 sm:shrink-0 items-center overflow-hidden rounded-full px-1 text-left touch-none select-none border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring whitespace-nowrap transition-colors duration-150",
        large ? "h-14" : "h-12",
        surfaceOnBackground
          ? cn(
              "bg-card border-border hover:border-foreground/30",
              thresholdMet && !isDone && "border-primary",
            )
          : flatTrack
            ? cn(
                "bg-muted dark:bg-background/75 border-transparent",
                thresholdMet && !isDone && "border-primary/60",
              )
            : cn(
                "glass-slider-track",
                thresholdMet && !isDone && "glass-slider-track-ready",
              ),
        isDone && "border-primary/60 bg-primary/15",
        className,
      )}
      aria-label={
        isDone
          ? `Primary focus confirmed: ${confirmationMessage}`
          : completing
          ? "Saving primary focus completion…"
          : thresholdMet
          ? "Threshold reached. Release to lock in primary focus"
          : "Complete today’s primary focus (swipe slider, click track, or press Enter)"
      }
    >
      {/* Concentric GPU-translated Emerald Wavefront Fill */}
      <div
        ref={wavefrontRef}
        className={cn(
          "glass-slider-wavefront",
          thresholdMet && "glass-slider-wavefront-ready"
        )}
        style={{ transform: "translate3d(-100%, 0, 0)", opacity: 0 }}
        aria-hidden="true"
      />

      {/* Base prompt ("Slide to complete") — glides & fades out cleanly ahead of puck */}
      <div
        ref={promptRef}
        className={cn(
          "pointer-events-none absolute inset-0 flex items-center justify-center pl-10 pr-4 select-none text-sm font-medium text-foreground/90 will-change-[transform,opacity]",
          (thresholdMet || isDone) && "opacity-0 transition-opacity duration-150"
        )}
      >
        <span className="truncate">
          {completing ? "Saving…" : "Slide to complete"}
        </span>
      </div>

      {/* Threshold prompt ("Release to lock in") — smooth crossfade when crossing 65% */}
      <div
        className={cn(
          "pointer-events-none absolute inset-0 flex items-center justify-center pl-4 pr-12 select-none text-[15px] font-semibold text-kinetic-ink transition-[transform,opacity] duration-150 ease-out",
          thresholdMet && !isDone ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1"
        )}
        aria-hidden={!thresholdMet || isDone}
      >
        <span className="truncate">Release to lock in</span>
      </div>

      {/* Final docked confirmation — smoothly reveals the exact moment puck reaches 100% */}
      <div
        className={cn(
          "pointer-events-none absolute inset-0 flex items-center justify-center pl-4 pr-12 select-none text-[15px] font-semibold text-kinetic-ink transition-[transform,opacity] duration-150 ease-out",
          isDone ? "opacity-100 scale-100" : "opacity-0 scale-95"
        )}
        aria-hidden={!isDone}
      >
        <span className="truncate">{confirmationMessage}</span>
      </div>

        {/* Tactile Handle Puck */}
      <span
        ref={handleRef}
        className={cn(
          "pointer-events-none absolute left-1 top-1/2 isolate flex -translate-y-1/2 items-center justify-center rounded-full",
          large ? "h-12 w-12" : "h-10 w-10",
          isDone
            ? "glass-slider-handle-done"
            : accentHandle
            ? thresholdMet
              ? "bg-primary border border-primary text-primary-foreground will-change-transform scale-105 transition-transform duration-150"
              : "bg-primary border border-primary text-primary-foreground will-change-transform transition-colors duration-150"
            : thresholdMet
            ? "glass-slider-handle glass-slider-handle-ready"
            : "glass-slider-handle"
        )}
        style={{ transform: "translate3d(0px, -50%, 0) scale(1)" }}
      >
        <ArrowRight
          className={cn(
            "absolute size-4 transition-[transform,opacity] duration-150 ease-out",
            isDone
              ? "opacity-0 scale-75 rotate-12"
              : accentHandle
              ? thresholdMet
                ? "opacity-100 scale-105 text-primary-foreground stroke-[2.5]"
                : "opacity-100 scale-100 text-primary-foreground stroke-[2.25]"
              : thresholdMet
              ? "opacity-100 scale-105 text-kinetic-ink stroke-[2.5]"
              : "opacity-100 scale-100 text-foreground"
          )}
          aria-hidden="true"
        />
        <Check
          className={cn(
            "absolute size-4 stroke-[3] text-primary-foreground transition-[transform,opacity] duration-150 ease-out",
            isDone ? "opacity-100 scale-100" : "opacity-0 scale-50"
          )}
          aria-hidden="true"
        />
      </span>
    </button>
  );
}

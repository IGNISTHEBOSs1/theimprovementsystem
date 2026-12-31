import * as React from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { useSafeReducedMotion } from "@/lib/useSafeReducedMotion";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";
import { cn } from "@/lib/utils";

export interface MagneticSliderOption<T extends string> {
  value: T;
  /** Short label placed directly beneath each stop (keep crisp for 360px widths). */
  label: string;
  /** Optional full human-readable text shown in the top-right readout when selected. */
  readout?: string;
}

interface MagneticSliderProps<T extends string> {
  options: readonly MagneticSliderOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  label?: string;
  readout?: string;
  ariaLabel: string;
  disabled?: boolean;
  /** When true, softens the track and thumb (e.g. while custom days override presets). */
  dimmed?: boolean;
  className?: string;
}

/**
 * Horizontal inset in px inside the track so the thumb stays fully nested
 * at index 0 and index N-1 without clipping or overhanging the capsule edge.
 */
const THUMB_SIZE = 28;
const TRACK_PADDING = 10;
const RAIL_INSET = TRACK_PADDING + THUMB_SIZE / 2;

/**
 * Applies gentle magnetic attraction toward the nearest discrete stop notch.
 * Near a stop, the thumb hugs the detent; crossing halfway releases smoothly
 * into the adjacent stop like a machined hardware selector.
 */
function applyMagneticPull(normalized: number, count: number): number {
  if (count <= 1) return 0;
  const maxIdx = count - 1;
  const clamped = Math.max(0, Math.min(1, normalized));
  const scaled = clamped * maxIdx;
  const nearest = Math.round(scaled);
  const delta = scaled - nearest; // [-0.5, 0.5]
  const absNorm = Math.min(1, Math.abs(delta) * 2); // [0, 1]
  // Power > 1 flattens velocity around each stop center (magnetic detent).
  const pulled = nearest + Math.sign(delta) * Math.pow(absNorm, 1.85) * 0.5;
  return Math.max(0, Math.min(1, pulled / maxIdx));
}

export function MagneticSlider<T extends string>({
  options,
  value,
  onChange,
  label,
  readout,
  ariaLabel,
  disabled = false,
  dimmed = false,
  className,
}: MagneticSliderProps<T>) {
  const prefersReduced = useSafeReducedMotion();
  const trackRef = React.useRef<HTMLDivElement>(null);
  const draggingRef = React.useRef(false);
  const activeIdxRef = React.useRef(-1);
  const [isDragging, setIsDragging] = React.useState(false);

  const count = options.length;
  const maxIdx = Math.max(1, count - 1);
  const selectedIndex = React.useMemo(() => {
    if (value === null) return 0;
    const idx = options.findIndex((opt) => opt.value === value);
    return idx >= 0 ? idx : 0;
  }, [options, value]);

  const targetProgress = count <= 1 ? 0 : selectedIndex / maxIdx;

  // Motion value stores normalized progress [0, 1] between first and last stop.
  const rawProgress = useMotionValue(targetProgress);
  const smoothProgress = useSpring(
    rawProgress,
    prefersReduced
      ? { stiffness: 1000, damping: 100, mass: 0.1 }
      : { ...TIS_SPRINGS.snap, stiffness: 460, damping: 32, mass: 0.7 },
  );

  // Sync external value changes when the user is not actively dragging.
  React.useEffect(() => {
    activeIdxRef.current = selectedIndex;
    if (!draggingRef.current) {
      rawProgress.set(targetProgress);
    }
  }, [selectedIndex, targetProgress, rawProgress]);

  const percentCss = useTransform(smoothProgress, (p) => `${Math.max(0, Math.min(1, p)) * 100}%`);
  const fillScaleX = useTransform(smoothProgress, (p) => Math.max(0, Math.min(1, p)));

  const fireDetentFeedback = React.useCallback((idx: number) => {
    if (idx === activeIdxRef.current) return;
    activeIdxRef.current = idx;
    triggerHaptic("selection");
    soundEngine.playNavigation();
    onChange(options[idx].value);
  }, [onChange, options]);

  const pointerToNormalized = React.useCallback((clientX: number) => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const usable = Math.max(1, rect.width - RAIL_INSET * 2);
    return Math.max(0, Math.min(1, (clientX - rect.left - RAIL_INSET) / usable));
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || count <= 1) return;
    e.preventDefault();
    draggingRef.current = true;
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);

    const normalized = pointerToNormalized(e.clientX);
    const idx = Math.round(normalized * maxIdx);
    const pulled = applyMagneticPull(normalized, count);
    rawProgress.set(pulled);
    fireDetentFeedback(idx);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || disabled || count <= 1) return;
    const normalized = pointerToNormalized(e.clientX);
    const idx = Math.round(normalized * maxIdx);
    const pulled = applyMagneticPull(normalized, count);
    rawProgress.set(pulled);
    fireDetentFeedback(idx);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Safe no-op if pointer capture was already released.
    }
    const normalized = pointerToNormalized(e.clientX);
    const idx = Math.round(normalized * maxIdx);
    const snapTarget = idx / maxIdx;
    rawProgress.set(snapTarget);
    if (idx !== selectedIndex) {
      fireDetentFeedback(idx);
    } else if (activeIdxRef.current !== idx) {
      activeIdxRef.current = idx;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || count <= 1) return;
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      nextIdx = Math.min(maxIdx, selectedIndex + 1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      nextIdx = Math.max(0, selectedIndex - 1);
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = maxIdx;
    }
    if (nextIdx === null) return;
    e.preventDefault();
    rawProgress.set(nextIdx / maxIdx);
    fireDetentFeedback(nextIdx);
  };

  const handleSelectOption = (idx: number) => {
    if (disabled || count <= 1) return;
    rawProgress.set(idx / maxIdx);
    if (idx === selectedIndex && value !== null) {
      // Still allow clicking back onto an active preset when dimmed (custom override).
      onChange(options[idx].value);
      triggerHaptic("selection");
      soundEngine.playNavigation();
      return;
    }
    fireDetentFeedback(idx);
  };

  const selectedOption = options[selectedIndex];
  const ariaValueText = selectedOption?.readout ?? selectedOption?.label ?? "";
  const displayReadout = readout !== undefined ? readout : ariaValueText;

  return (
    <div className={cn("space-y-1.5", className)}>
      {(label || displayReadout) && (
        <div className="flex items-center justify-between gap-2 px-0.5">
          {label ? (
            <span className="text-[13px] font-medium text-foreground">{label}</span>
          ) : (
            <span />
          )}
          {displayReadout && (
            <span
              className={cn(
                "text-[12px] font-mono font-medium tabular-nums truncate transition-colors",
                dimmed ? "text-muted-foreground" : "text-kinetic-ink",
              )}
            >
              {displayReadout}
            </span>
          )}
        </div>
      )}

      {/* Interactive magnetic capsule track */}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={maxIdx}
        aria-valuenow={selectedIndex}
        aria-valuetext={ariaValueText}
        aria-disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onKeyDown={handleKeyDown}
        className={cn(
          "relative h-12 w-full rounded-full border border-border bg-muted select-none touch-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          disabled ? "opacity-45 cursor-not-allowed" : "cursor-pointer",
        )}
      >
        {/* Inner rail container matching thumb travel bounds */}
        <div
          className="absolute inset-y-0 pointer-events-none flex items-center"
          style={{ left: RAIL_INSET, right: RAIL_INSET }}
        >
          {/* Base rail */}
          <div className="relative h-1.5 w-full rounded-full bg-border">
            {/* Active filled rail segment */}
            <motion.div
              className={cn(
                "absolute inset-0 origin-left rounded-full transition-colors duration-150",
                dimmed ? "bg-muted-foreground/35" : "bg-primary",
              )}
              style={{ scaleX: fillScaleX }}
            />
          </div>

          {/* Discrete magnetic notch dots (flush inside rail) */}
          {options.map((option, idx) => {
            const pct = count <= 1 ? 0 : (idx / maxIdx) * 100;
            const passed = !dimmed && idx <= selectedIndex;
            return (
              <span
                key={option.value}
                aria-hidden="true"
                className={cn(
                  "absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors duration-150",
                  passed
                    ? "size-1 bg-primary-foreground/45"
                    : "size-1.5 bg-muted-foreground/50",
                )}
                style={{ left: `${pct}%` }}
              />
            );
          })}

          {/* Sliding tactile knob thumb */}
          <motion.div
            aria-hidden="true"
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center"
            style={{ left: percentCss }}
          >
            <motion.div
              animate={{
                scale: isDragging ? 1.12 : 1,
              }}
              transition={prefersReduced ? { duration: 0.01 } : TIS_SPRINGS.snap}
              className={cn(
                "flex items-center justify-center rounded-full border-2 border-card transition-colors duration-150",
                dimmed ? "bg-muted-foreground/70" : "bg-primary",
              )}
              style={{ width: THUMB_SIZE, height: THUMB_SIZE }}
            >
              <span
                className={cn(
                  "size-2 rounded-full transition-colors duration-150",
                  dimmed ? "bg-card" : "bg-primary-foreground",
                )}
              />
            </motion.div>
          </motion.div>
        </div>
      </div>

      {/* Stop buttons / labels centered mathematically beneath each notch dot */}
      <div
        className="relative h-5 w-full"
        style={{ paddingLeft: RAIL_INSET, paddingRight: RAIL_INSET }}
      >
        <div className="relative h-full w-full">
          {options.map((option, idx) => {
            const pct = count <= 1 ? 0 : (idx / maxIdx) * 100;
            const isActive = !dimmed && idx === selectedIndex;
            return (
              <button
                key={option.value}
                type="button"
                disabled={disabled}
                onClick={() => handleSelectOption(idx)}
                className={cn(
                  "absolute top-0 -translate-x-1/2 min-h-[32px] -mt-1 flex items-center justify-center px-1.5 text-[11px] leading-tight whitespace-nowrap transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md",
                  isActive
                    ? "text-foreground font-semibold"
                    : "text-muted-foreground font-medium hover:text-foreground",
                )}
                style={{ left: `${pct}%` }}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

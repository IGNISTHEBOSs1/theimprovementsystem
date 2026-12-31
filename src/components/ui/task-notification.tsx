import { CalendarClock, Check } from "lucide-react";

export interface TaskNotificationProps {
  taskName?: string;
  statusLabel?: string;
  variant?: "complete" | "reschedule";
  onUndo: () => void;
}

/**
 * Flat, solid task notification with 5-second undo window matching Kinetic's
 * semantic card, hairline border, and action-and-progress green tokens.
 */
export function TaskNotification({
  taskName = "Task",
  statusLabel = "Done for today",
  variant = "complete",
  onUndo,
}: TaskNotificationProps) {
  return (
    <div
      className="relative flex w-[min(360px,calc(100vw-32px))] items-center gap-3 overflow-hidden rounded-[20px] border border-border bg-card shadow-elevated pl-3.5 pr-2.5 py-2.5 font-sans"
      role="status"
      aria-live="polite"
    >
      {/* Left: icon badge */}
      {variant === "reschedule" ? (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-foreground">
          <CalendarClock className="size-4" aria-hidden="true" />
        </span>
      ) : (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check className="size-4 stroke-[2.75]" aria-hidden="true" />
        </span>
      )}

      {/* Middle: label + task title */}
      <div className="flex-1 min-w-0 py-0.5 text-left">
        <p className="text-[12px] font-medium text-muted-foreground leading-tight truncate">
          {statusLabel}
        </p>
        <p className="text-[14px] font-semibold text-foreground leading-snug truncate">
          {taskName}
        </p>
      </div>

      {/* Right: enclosed 44px Undo button */}
      <button
        type="button"
        onClick={onUndo}
        className="min-h-[44px] px-4 shrink-0 inline-flex items-center justify-center whitespace-nowrap rounded-[12px] border border-border bg-muted hover:bg-muted/80 text-[13px] font-semibold text-foreground transition-colors active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Undo
      </button>

      {/* Bottom 5s undo window bar */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-primary origin-left motion-reduce:hidden"
        style={{
          animation: "kinetic-toast-countdown 5s linear forwards",
        }}
      />
      <style>{`
        @keyframes kinetic-toast-countdown {
          from { transform: scaleX(1); }
          to { transform: scaleX(0); }
        }
      `}</style>
    </div>
  );
}

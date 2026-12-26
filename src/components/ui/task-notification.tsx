import { Check } from "lucide-react";

export interface TaskNotificationProps {
  taskName?: string;
  onUndo: () => void;
}

/**
 * Flat, solid task-completion undo notification matching Kinetic's
 * semantic card, hairline border, and action-and-progress green tokens.
 */
export function TaskNotification({
  taskName = "Task",
  onUndo,
}: TaskNotificationProps) {
  return (
    <div
      className="relative flex w-[min(360px,calc(100vw-32px))] items-center gap-3 overflow-hidden rounded-[20px] border border-border bg-card pl-3 pr-2 py-2 font-sans"
      role="status"
      aria-live="polite"
    >
      {/* Left: solid green completion check (matches Dashboard completed rows) */}
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Check className="size-4 stroke-[2.75]" aria-hidden="true" />
      </span>

      {/* Middle: label + task title */}
      <div className="flex-1 min-w-0 py-1 text-left">
        <p className="text-[12px] font-medium text-muted-foreground leading-tight">
          Done for today
        </p>
        <p className="text-[15px] font-medium text-foreground leading-snug truncate">
          {taskName}
        </p>
      </div>

      {/* Right: flat 44px Undo button */}
      <button
        type="button"
        onClick={onUndo}
        className="min-h-[44px] px-4 shrink-0 inline-flex items-center justify-center whitespace-nowrap rounded-[12px] bg-muted hover:bg-muted/80 text-[14px] font-semibold text-foreground transition-colors active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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

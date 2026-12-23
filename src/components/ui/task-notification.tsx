import { Check } from "lucide-react";

export interface TaskNotificationProps {
  taskName?: string;
  onUndo: () => void;
}

/**
 * Glassmorphic task-completion undo notification.
 * Uses CSS theme tokens so it adapts cleanly to dark and light modes
 * and stays strictly within Kinetic's centralized color system.
 */
export function TaskNotification({
  taskName = "Task",
  onUndo,
}: TaskNotificationProps) {
  return (
    <div
      className="relative flex w-[min(344px,calc(100vw-40px))] h-[56px] items-center gap-3 rounded-[20px] bg-card/75 px-4 py-3 font-sans backdrop-blur-xl shadow-elevated mb-[calc(72px+env(safe-area-inset-bottom,0px))] lg:mb-0"
      style={{
        backgroundImage:
          "linear-gradient(135deg, hsl(var(--foreground) / 0.08) 0%, hsl(var(--foreground) / 0) 100%)",
      }}
      role="status"
      aria-live="polite"
    >
      {/* Crisp 1px diagonal glass rim border */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[20px] p-[1px]"
        style={{
          background:
            "linear-gradient(135deg, hsl(var(--foreground) / 0.35) 0%, hsl(var(--foreground) / 0.05) 100%)",
          WebkitMask:
            "linear-gradient(hsl(var(--foreground)) 0 0) content-box, linear-gradient(hsl(var(--foreground)) 0 0)",
          WebkitMaskComposite: "xor",
          maskComposite: "exclude",
        }}
      />

      {/* Left: 32x32 completed checkbox (8px concentric radius) */}
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-primary/40 bg-primary/20 text-primary">
        <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
      </div>

      {/* Middle: Task title */}
      <span className="flex-1 truncate text-[18px] font-medium leading-[24px] text-foreground">
        {taskName}
      </span>

      {/* Right: 32px tall glass Undo button (8px concentric radius) */}
      <button
        type="button"
        onClick={onUndo}
        className="flex h-8 shrink-0 items-center justify-center whitespace-nowrap rounded-[8px] bg-foreground/[0.12] px-3 py-1.5 text-[15px] font-semibold leading-[20px] text-foreground outline outline-1 outline-offset-[-1px] outline-foreground/25 transition hover:bg-foreground/20 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Undo
      </button>
    </div>
  );
}

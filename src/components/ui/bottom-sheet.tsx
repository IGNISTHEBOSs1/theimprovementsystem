import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";
import { triggerHaptic } from "@/lib/haptics";

const BottomSheet = DialogPrimitive.Root;
const BottomSheetTrigger = DialogPrimitive.Trigger;
const BottomSheetPortal = DialogPrimitive.Portal;
const BottomSheetClose = DialogPrimitive.Close;

const BottomSheetOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-background/80",
      "data-[state=open]:animate-in data-[state=closed]:animate-out",
      "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      "data-[state=open]:duration-250 data-[state=closed]:duration-200",
      "motion-reduce:animate-none",
      className,
    )}
    {...props}
  />
));
BottomSheetOverlay.displayName = "BottomSheetOverlay";

interface BottomSheetContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  /** Prevent dismissing via drag handle, backdrop click, or close button while saving. */
  dismissLocked?: boolean;
  /** Accessible label for the naked top-right close button. */
  closeLabel?: string;
  /** Callback fired when swipe-down dismiss triggers (falls back to clicking close button). */
  onSwipeDismiss?: () => void;
}

const DISMISS_DISTANCE_PX = 96;
const DISMISS_VELOCITY_PX_PER_MS = 0.15;

const BottomSheetContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  BottomSheetContentProps
>(
  (
    {
      className,
      children,
      dismissLocked = false,
      closeLabel = "Close",
      onSwipeDismiss,
      onEscapeKeyDown,
      onPointerDownOutside,
      onInteractOutside,
      onOpenAutoFocus,
      ...props
    },
    ref,
  ) => {
    const closeRef = React.useRef<HTMLButtonElement | null>(null);
    const dragStartRef = React.useRef<{ y: number; time: number; pointerId: number } | null>(null);
    const [dragY, setDragY] = React.useState(0);
    const [isDragging, setIsDragging] = React.useState(false);

    const requestClose = React.useCallback(() => {
      if (dismissLocked) return;
      if (onSwipeDismiss) {
        onSwipeDismiss();
      } else {
        closeRef.current?.click();
      }
    }, [dismissLocked, onSwipeDismiss]);

    const handleHandlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (dismissLocked || e.button > 0) return;
      // Do not intercept taps on interactive controls inside the handle strip
      const target = e.target as HTMLElement | null;
      if (target?.closest("button, a, input, select, textarea, [role='button']")) return;
      dragStartRef.current = {
        y: e.clientY,
        time: performance.now(),
        pointerId: e.pointerId,
      };
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
    };

    const handleHandlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const start = dragStartRef.current;
      if (!start || start.pointerId !== e.pointerId) return;
      const dy = e.clientY - start.y;
      // Gentle resistance upward, 1:1 follow downward
      if (dy <= 0) {
        setDragY(Math.max(-12, dy * 0.15));
      } else {
        setDragY(dy);
      }
    };

    const finishDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
      const start = dragStartRef.current;
      if (!start || start.pointerId !== e.pointerId) return;
      dragStartRef.current = null;
      setIsDragging(false);

      if (cancelled) {
        setDragY(0);
        return;
      }

      const dy = e.clientY - start.y;
      const dt = Math.max(1, performance.now() - start.time);
      const velocity = dy / dt;

      if (
        !dismissLocked &&
        (dy >= DISMISS_DISTANCE_PX || (dy > 18 && velocity >= DISMISS_VELOCITY_PX_PER_MS))
      ) {
        triggerHaptic("light");
        setDragY(0);
        requestClose();
      } else {
        setDragY(0);
      }
    };

    return (
      <BottomSheetPortal>
        <BottomSheetOverlay />
        <DialogPrimitive.Content
          ref={ref}
          tabIndex={-1}
          style={{
            translate: dragY !== 0 ? `0 ${dragY}px` : undefined,
            transition: isDragging
              ? "none"
              : "translate 240ms cubic-bezier(0.32, 0.72, 0, 1)",
          }}
          onOpenAutoFocus={(e) => {
            onOpenAutoFocus?.(e);
            if (e.defaultPrevented) return;
            const target = e.currentTarget as HTMLElement | null;
            if (target && !target.querySelector("[autofocus]")) {
              e.preventDefault();
              target.focus({ preventScroll: true });
            }
          }}
          onEscapeKeyDown={(e) => {
            if (dismissLocked) e.preventDefault();
            onEscapeKeyDown?.(e);
          }}
          onPointerDownOutside={(e) => {
            if (dismissLocked) e.preventDefault();
            onPointerDownOutside?.(e);
          }}
          onInteractOutside={(e) => {
            if (dismissLocked) e.preventDefault();
            onInteractOutside?.(e);
          }}
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 isolate mx-auto flex w-full md:max-w-lg max-h-[88dvh] flex-col",
            "rounded-t-[24px] border-t md:border-x border-border bg-card shadow-elevated",
            "overflow-y-auto overscroll-contain focus:outline-none",
            "px-5 pt-2 pb-[calc(20px+env(safe-area-inset-bottom,0px))] sm:px-6",
            "data-[state=open]:animate-in data-[state=closed]:animate-out",
            "data-[state=open]:duration-300 data-[state=closed]:duration-200",
            "data-[state=open]:ease-sheetIn data-[state=closed]:ease-sheetOut",
            "data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom",
            "motion-reduce:animate-none",
            className,
          )}
          {...props}
        >
          {/* Swipe-to-dismiss grabber strip + naked close icon (Apple HIG aligned, zero box) */}
          <div
            data-sheet-handle
            onPointerDown={handleHandlePointerDown}
            onPointerMove={handleHandlePointerMove}
            onPointerUp={(e) => finishDrag(e, false)}
            onPointerCancel={(e) => finishDrag(e, true)}
            className="relative flex min-h-[40px] items-center justify-center pt-1 pb-2 touch-none select-none shrink-0 cursor-grab active:cursor-grabbing"
          >
            <span
              aria-hidden="true"
              className="h-1 w-9 rounded-full bg-muted-foreground/35"
            />
            <DialogPrimitive.Close
              ref={closeRef}
              disabled={dismissLocked}
              aria-label={closeLabel}
              className="absolute -right-2 -top-0.5 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-muted-foreground hover:text-foreground transition-colors active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none cursor-pointer"
            >
              <X className="size-5" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>

          {children}
        </DialogPrimitive.Content>
      </BottomSheetPortal>
    );
  },
);
BottomSheetContent.displayName = "BottomSheetContent";

const BottomSheetHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn("flex flex-col space-y-1 text-left pr-2", className)}
    {...props}
  />
);
BottomSheetHeader.displayName = "BottomSheetHeader";

const BottomSheetFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn("flex flex-col items-stretch gap-2.5 pt-2", className)}
    {...props}
  />
);
BottomSheetFooter.displayName = "BottomSheetFooter";

const BottomSheetTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("text-[17px] font-semibold leading-snug tracking-tight text-foreground", className)}
    {...props}
  />
));
BottomSheetTitle.displayName = "BottomSheetTitle";

const BottomSheetDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-[13px] leading-relaxed text-muted-foreground", className)}
    {...props}
  />
));
BottomSheetDescription.displayName = "BottomSheetDescription";

export {
  BottomSheet,
  BottomSheetPortal,
  BottomSheetOverlay,
  BottomSheetClose,
  BottomSheetTrigger,
  BottomSheetContent,
  BottomSheetHeader,
  BottomSheetFooter,
  BottomSheetTitle,
  BottomSheetDescription,
};

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap text-cta font-semibold tracking-tight select-none transition-[transform,color,background-color,border-color,opacity] duration-150 ease-[cubic-bezier(0.32,0.72,0,1)] outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-100 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary hover:bg-primary-hover text-primary-foreground shadow-primary",
        neon:
          "bg-primary hover:bg-primary-hover text-primary-foreground border border-primary/50 shadow-primary",
        "ghost-primary":
          "border border-border text-kinetic-ink bg-transparent hover:bg-muted",
        glass:
          "bg-card border border-border text-foreground hover:bg-muted",
        destructive:
          "bg-destructive/10 border border-destructive/40 text-destructive hover:bg-destructive hover:text-destructive-foreground",
        outline:
          "border border-border bg-card text-foreground hover:bg-muted hover:border-foreground/30",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-muted",
        ghost: "hover:bg-muted hover:text-foreground",
        link: "text-kinetic-ink underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-[44px] px-5 py-2.5 rounded-[12px] text-cta font-semibold",
        pill: "min-h-[44px] px-5 py-2.5 rounded-[12px] text-cta font-semibold",
        sm: "min-h-[44px] px-4 py-2 rounded-[12px] text-btn-sm font-medium",
        lg: "min-h-[44px] px-6 py-3 rounded-[12px] text-cta font-semibold",
        icon: "min-h-[44px] min-w-[44px] h-11 w-11 rounded-[12px] p-0",
        "icon-pill": "min-h-[44px] min-w-[44px] h-11 w-11 rounded-[12px] p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
  still?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, still = false, children, disabled, onClick, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    // Haptic scope: only the "default" (primary-action) variant, and only
    // real <button> presses — not asChild (that's almost always a Link/
    // nav wrapper, where a buzz on every navigation would be noise, not
    // confirmation), and not disabled/loading (nothing to confirm yet).
    // QuestCard/PrimaryActionPanel already fire their own success-pattern
    // haptic on actual completion; this covers every OTHER primary button
    // (Save, Choose today's focus, Try again, etc.) with a lighter tap.
    const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
      if (!asChild && !disabled && !loading) {
        if (variant === "destructive") {
          soundEngine.playDestructive();
        } else {
          soundEngine.playButtonPress();
        }
        if (variant === undefined || variant === "default") {
          triggerHaptic("light");
        }
      }
      onClick?.(event);
    };
    return (
      <Comp
        className={cn(
          buttonVariants({ variant, size }),
          loading
            ? "cursor-wait opacity-90"
            : "disabled:bg-muted disabled:text-muted-foreground disabled:border-border disabled:shadow-none",
          !still && "enabled:active:scale-[0.97]",
          className,
        )}
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        onClick={asChild ? onClick : handleClick}
        {...props}
      >
        {asChild ? (
          children
        ) : (
          <>
            {loading && <Loader2 className="animate-spin" />}
            {children}
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };

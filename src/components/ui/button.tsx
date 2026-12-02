import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium tracking-tight select-none transition-all duration-150 ease-out outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#005EC4]/35 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-[#005EC4] hover:bg-[#004CA0] text-white shadow-xs shadow-[#005EC4]/25",
        neon:
          "bg-[#005EC4] hover:bg-[#004CA0] text-white shadow-xs shadow-[#005EC4]/30 border border-[#005EC4]/50",
        "ghost-primary":
          "border border-[#005EC4]/35 text-[#005EC4] dark:text-sky-400 bg-transparent hover:bg-[#005EC4]/10 hover:border-[#005EC4]/50",
        glass:
          "bg-card/90 border border-border/80 text-foreground backdrop-blur-md hover:bg-muted/80 shadow-xs",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90 shadow-xs border border-destructive/20",
        outline:
          "border border-border/80 bg-card/60 text-foreground hover:bg-[#005EC4]/10 hover:text-[#005EC4] dark:hover:text-sky-400 hover:border-[#005EC4]/40 shadow-xs",
        secondary:
          "bg-secondary/90 text-secondary-foreground hover:bg-secondary shadow-xs",
        ghost: "hover:bg-accent/10 hover:text-accent-foreground",
        link: "text-[#005EC4] dark:text-sky-400 underline-offset-4 hover:underline",
      },
      size: {
        default: "px-5 py-2.5 rounded-xl text-sm font-medium tracking-tight",
        pill: "px-5 py-2.5 rounded-full text-sm font-medium tracking-tight",
        sm: "px-3.5 py-1.5 rounded-xl text-xs font-medium tracking-tight",
        lg: "px-6 py-3 rounded-xl text-base font-medium tracking-tight",
        icon: "h-10 w-10 rounded-xl p-0",
        "icon-pill": "h-10 w-10 rounded-full p-0",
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
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, children, disabled, onClick, ...props }, ref) => {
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
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || loading}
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

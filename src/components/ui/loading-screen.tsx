import React from "react";
import { Loader2 } from "lucide-react";
import { Atom } from "loading-dev";
import { WaitChecklist } from "@/components/ui/wait-checklist";
import { cn } from "@/lib/utils";

const DEFAULT_LOADING_STEPS = [
  "Checking session",
  "Loading goal",
  "Opening Home",
] as const;

export function AtomDemo({ size = 48 }: { size?: number; className?: string }) {
  return <Atom size={size} />;
}

export function LoadingScreen({
  message,
  steps,
}: {
  message?: string;
  steps?: readonly string[];
}) {
  const activeSteps =
    steps && steps.length > 0
      ? steps
      : message
        ? [message, "Syncing data", "Opening view"]
        : DEFAULT_LOADING_STEPS;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center gap-5 px-5 select-none relative z-50">
      <div className="flex items-center justify-center text-foreground">
        <AtomDemo size={44} />
      </div>
      <WaitChecklist steps={activeSteps} label={message || "Loading Kinetic"} />
    </div>
  );
}

export function PageLoading({
  steps,
  className,
}: {
  steps: readonly string[];
  className?: string;
}) {
  return (
    <div
      className={cn("min-h-[64dvh] w-full px-5 flex flex-col items-center justify-center gap-4", className)}
      aria-busy="true"
    >
      <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
      <WaitChecklist steps={steps} />
    </div>
  );
}

export function CockpitRouteSkeleton() {
  return <PageLoading steps={["Opening page", "Loading view"]} />;
}

export default LoadingScreen;

import React from "react";
import { Atom } from "loading-dev";

export function AtomDemo({ size = 48 }: { size?: number; className?: string }) {
  return <Atom size={size} />;
}

export function LoadingScreen({ message }: { message?: string }) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center gap-4 select-none relative z-50">
      <div className="flex items-center justify-center text-foreground">
        <AtomDemo size={48} />
      </div>
      {message && (
        <p className="text-xs font-mono font-medium text-muted-foreground animate-pulse">
          {message}
        </p>
      )}
    </div>
  );
}

export function CockpitRouteSkeleton() {
  return (
    <div className="w-full px-5 sm:px-6 lg:px-8 pt-2 pb-2 sm:py-6 space-y-6" aria-busy="true" aria-label="Loading workspace">
      {/* PageHeader Skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-border/60">
        <div className="space-y-2">
          <div className="h-3 w-28 rounded bg-muted/60 animate-pulse" />
          <div className="h-8 w-56 rounded-lg bg-muted/60 animate-pulse" />
        </div>
        <div className="h-8 w-36 rounded-full bg-muted/60 animate-pulse" />
      </div>

      {/* Primary Card Skeleton */}
      <div className="rounded-[20px] border border-border bg-card p-6 animate-pulse space-y-4 milled-slab">
        <div className="flex items-center justify-between">
          <div className="h-4 w-32 rounded-[12px] bg-muted" />
          <div className="h-4 w-20 rounded-[12px] bg-muted" />
        </div>
        <div className="h-7 w-3/4 rounded-[12px] bg-muted" />
        <div className="h-4 w-1/2 rounded-[12px] bg-muted" />
      </div>

      {/* 2-Column Bento Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-[20px] border border-border bg-card p-6 animate-pulse space-y-3 milled-slab">
          <div className="flex items-center justify-between">
            <div className="h-3.5 w-24 rounded-[12px] bg-muted" />
            <div className="h-3.5 w-16 rounded-[12px] bg-muted" />
          </div>
          <div className="h-9 w-20 rounded-[12px] bg-muted" />
          <div className="h-2 w-full rounded-[12px] bg-muted" />
          <div className="h-3 w-40 rounded-[12px] bg-muted" />
        </div>
        <div className="rounded-[20px] border border-border bg-card p-6 animate-pulse space-y-3 milled-slab">
          <div className="flex items-center justify-between">
            <div className="h-3.5 w-24 rounded-[12px] bg-muted" />
            <div className="h-3.5 w-16 rounded-[12px] bg-muted" />
          </div>
          <div className="h-9 w-20 rounded-[12px] bg-muted" />
          <div className="h-2 w-full rounded-[12px] bg-muted" />
          <div className="h-3 w-40 rounded-[12px] bg-muted" />
        </div>
      </div>
    </div>
  );
}

export default LoadingScreen;

import { Compass, ShieldCheck } from "lucide-react";
import type { GoalStats } from "@/lib/trajectory";

interface DirectionCardProps {
  name: string;
  // Summary of what the current goal has actually gotten from the user so far
  goalStats?: GoalStats;
  bufferDaysRemaining?: number;
  elapsedDays?: number;
}

// Visual ring of completed anchors toward the 90-anchor 90-day horizon
function CompletionRing({ completed, total = 90 }: { completed: number; total?: number }) {
  const size = 64;
  const stroke = 5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const fraction = total > 0 ? Math.min(1, completed / total) : 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" role="img" aria-label={`${completed} of ${total} goal steps completed`}>
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="hsl(var(--foreground) / 0.15)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="hsl(var(--primary))"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - fraction)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        className="transition-[stroke-dashoffset] duration-500 ease-smooth"
      />
      <text x="50%" y="47%" textAnchor="middle" className="fill-foreground text-[15px] font-semibold font-mono">{completed}</text>
      <text x="50%" y="66%" textAnchor="middle" className="fill-muted-foreground text-[9px] font-mono">of {total}</text>
    </svg>
  );
}

export function DirectionCard({ name, goalStats, bufferDaysRemaining = 9, elapsedDays = 1 }: DirectionCardProps) {
  return (
    <section className="rounded-2xl border border-border/80 bg-card/60 p-5 shadow-sm" aria-labelledby="direction-heading">
      <div className="flex items-start gap-3">
        <Compass className="mt-0.5 size-4 shrink-0 text-primary/80" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-label text-muted-foreground">Your direction</p>
          <h2 id="direction-heading" className="mt-1 text-lg font-semibold tracking-tight text-foreground">
            90-Day Execution Trajectory
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            Paced to absorb up to 9 off-days without compromising your target completion date.
          </p>

          {goalStats && (
            <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-4 rounded-xl bg-muted/35 p-3.5 border border-border/70">
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <CompletionRing completed={goalStats.completed} total={90} />
                <div className="min-w-0">
                  <p className="text-body-sm font-semibold text-foreground tabular-nums">
                    {goalStats.completed} of 90 steps completed
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5 truncate">
                    Active horizon · {name}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-3 divide-x divide-border/60 rounded-lg border border-border/60 bg-background/60 px-1 py-2 shrink-0 sm:min-w-[230px]">
                <div className="px-2.5 text-center">
                  <span className="block text-[10px] font-medium text-muted-foreground">Steps</span>
                  <span className="block text-xs font-mono font-semibold text-foreground tabular-nums mt-0.5">
                    {goalStats.completed}/90
                  </span>
                </div>
                <div className="px-2.5 text-center">
                  <span className="block text-[10px] font-medium text-muted-foreground">Flex</span>
                  <span className="inline-flex items-center justify-center gap-1 text-xs font-mono font-semibold text-kinetic-ink tabular-nums mt-0.5">
                    <ShieldCheck className="size-3 shrink-0" aria-hidden="true" />
                    {bufferDaysRemaining}/9
                  </span>
                </div>
                <div className="px-2.5 text-center">
                  <span className="block text-[10px] font-medium text-muted-foreground">Day</span>
                  <span className="block text-xs font-mono font-semibold text-foreground tabular-nums mt-0.5">
                    {elapsedDays}
                  </span>
                </div>
              </div>
            </div>
          )}
          {!goalStats && (
            <p className="mt-2 text-body-sm text-muted-foreground">No North Star goal set yet.</p>
          )}
        </div>
      </div>
    </section>
  );
}

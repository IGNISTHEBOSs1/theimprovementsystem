import { ArrowRight } from "lucide-react";
import type { GuideDiagram } from "@/lib/guideVisuals";
import { cn } from "@/lib/utils";

interface InsightVisualProps {
  diagram: GuideDiagram;
  compact?: boolean;
}

export function InsightVisual({ diagram, compact = false }: InsightVisualProps) {
  switch (diagram.kind) {
    case "bars":
      return (
        <div className={cn("space-y-2.5 min-w-0", compact && "space-y-2")}>
          {diagram.rows.map((row) => (
            <div key={row.label} className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[12px] leading-[1.35] min-w-0">
                <span className="font-medium text-foreground/85 break-words min-w-0">
                  {row.label}
                </span>
                <span
                  className={cn(
                    "font-mono tabular-nums font-semibold",
                    row.accent === "primary"
                      ? "text-kinetic-ink"
                      : row.accent === "danger"
                        ? "text-destructive"
                        : row.accent === "neutral"
                          ? "text-foreground/80"
                          : "text-muted-foreground",
                  )}
                >
                  {row.display}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-muted">
                <div
                  className={cn(
                    "h-full rounded-full transition-[width] duration-300",
                    row.accent === "primary"
                      ? "bg-primary"
                      : row.accent === "danger"
                        ? "bg-destructive"
                        : row.accent === "neutral"
                          ? "bg-foreground/45"
                          : "bg-muted-foreground/40",
                  )}
                  style={{ width: `${row.valuePct > 0 ? Math.max(4, row.valuePct) : 0}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      );

    case "weekdays":
      return (
        <div className="rounded-[12px] bg-muted/40 px-3.5 py-3 space-y-2.5 min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[12px] leading-[1.35] min-w-0">
            <span className="font-mono tabular-nums font-semibold text-foreground break-words">
              {diagram.summaryLeft}
            </span>
            <span className="font-mono tabular-nums font-medium text-muted-foreground break-words">
              {diagram.summaryRight}
            </span>
          </div>

          <div
            className="grid grid-cols-7 gap-1.5 items-end"
            role="img"
            aria-label={`${diagram.summaryLeft}, ${diagram.summaryRight}`}
          >
            {diagram.days.map((day) => {
              const heightPct =
                day.ratePct === null ? 16 : Math.max(12, day.ratePct);
              return (
                <div
                  key={day.name}
                  className="flex flex-col items-center gap-1.5 min-w-0"
                >
                  <div className="w-full h-11 flex items-end justify-center">
                    <div
                      className={cn(
                        "w-full max-w-[22px] rounded-[5px] transition-all duration-300",
                        day.state === "strong"
                          ? "bg-primary"
                          : day.state === "weak"
                            ? "bg-destructive"
                            : day.state === "neutral"
                              ? "bg-muted-foreground/45"
                              : "border border-dashed border-muted-foreground/30 bg-transparent",
                      )}
                      style={{ height: `${heightPct}%` }}
                      title={
                        day.ratePct !== null
                          ? `${day.name}: ${day.ratePct}%`
                          : `${day.name}: no tasks`
                      }
                    />
                  </div>
                  <span
                    className={cn(
                      "text-[11px] font-mono leading-none",
                      day.state === "weak"
                        ? "text-destructive font-semibold"
                        : day.state === "strong"
                          ? "text-kinetic-ink font-medium"
                          : "text-muted-foreground",
                    )}
                  >
                    {day.short}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      );

    case "timeline":
      return (
        <div className="space-y-2 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            {diagram.cells.map((cell, idx) => (
              <div
                key={`${cell.label}-${idx}`}
                title={cell.label}
                className={cn(
                  "h-5 flex-1 max-w-[28px] rounded-[5px]",
                  cell.state === "done" && "bg-primary",
                  cell.state === "break" &&
                    "border border-dashed border-muted-foreground/45 bg-transparent",
                  cell.state === "missed" &&
                    "bg-destructive/20 border border-destructive/45",
                  cell.state === "today" &&
                    "bg-primary/20 border border-primary",
                )}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[12px] text-muted-foreground leading-[1.35] min-w-0">
            <span className="break-words min-w-0">{diagram.captionLeft}</span>
            <span className="font-mono tabular-nums text-foreground/85 break-words">
              {diagram.captionRight}
            </span>
          </div>
        </div>
      );

    case "dual-dots":
      return (
        <div className="rounded-[12px] bg-muted/40 px-3.5 py-3 space-y-2.5 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 min-w-0">
            <span className="sm:w-20 shrink-0 text-[12px] font-medium text-foreground/85 break-words">
              {diagram.topLabel}
            </span>
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              {diagram.days.map((d, idx) => (
                <div
                  key={`top-${idx}`}
                  className={cn(
                    "h-4 flex-1 max-w-[26px] rounded-[4px]",
                    d.routineDone ? "bg-primary" : "bg-muted",
                  )}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 min-w-0">
            <span className="sm:w-20 shrink-0 text-[12px] font-medium text-muted-foreground break-words">
              {diagram.bottomLabel}
            </span>
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              {diagram.days.map((d, idx) => (
                <div
                  key={`bot-${idx}`}
                  className={cn(
                    "h-4 flex-1 max-w-[26px] rounded-[4px]",
                    d.goalDone
                      ? "bg-primary"
                      : "border border-dashed border-muted-foreground/45 bg-transparent",
                  )}
                />
              ))}
            </div>
          </div>
        </div>
      );

    case "blocks": {
      const count = Math.min(12, Math.max(1, diagram.total));
      const filled = Math.min(
        count,
        Math.max(0, Math.round((diagram.filled / Math.max(1, diagram.total)) * count)),
      );
      return (
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[12px] leading-[1.35] min-w-0">
            <span className="text-muted-foreground break-words min-w-0">{diagram.leftLabel}</span>
            <span className="font-mono tabular-nums font-semibold text-foreground break-words">
              {diagram.rightLabel}
            </span>
          </div>
          <div
            className="grid gap-1.5"
            style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: count }).map((_, idx) => {
              const isOn = idx < filled;
              return (
                <div
                  key={idx}
                  className={cn(
                    "h-2.5 rounded-[4px]",
                    isOn
                      ? diagram.fillTone === "primary"
                        ? "bg-primary"
                        : diagram.fillTone === "danger"
                          ? "bg-destructive"
                          : diagram.fillTone === "neutral"
                            ? "bg-foreground/45"
                            : "bg-muted-foreground/45"
                      : "border border-dashed border-muted-foreground/35 bg-transparent",
                  )}
                />
              );
            })}
          </div>
        </div>
      );
    }

    case "chain":
      return (
        <div className="rounded-[12px] bg-muted/40 px-3.5 py-3 space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[13px] min-w-0">
            <span className="font-medium text-foreground break-words min-w-0">
              {diagram.stepA}
            </span>
            <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span
              className={cn(
                "font-mono tabular-nums font-semibold break-words min-w-0",
                diagram.tone === "danger"
                  ? "text-destructive"
                  : diagram.tone === "neutral"
                    ? "text-foreground/85"
                    : "text-kinetic-ink",
              )}
            >
              {diagram.stepB}
            </span>
          </div>
          <p className="text-[12px] text-muted-foreground leading-[1.35] break-words">
            {diagram.caption}
          </p>
        </div>
      );

    case "starter":
    default:
      return (
        <div className="flex flex-wrap items-center gap-2">
          {diagram.focusCount > 0 && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-[10px] bg-primary/10 text-kinetic-ink text-[12px] font-medium">
              {diagram.focusCount} focus today
            </span>
          )}
          {diagram.routineCount > 0 && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-[10px] bg-muted text-foreground/85 text-[12px] font-medium">
              {diagram.routineCount} {diagram.routineCount === 1 ? "routine" : "routines"}
            </span>
          )}
          {diagram.total > 0 && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-[10px] bg-muted text-muted-foreground font-mono tabular-nums text-[12px] font-medium">
              {diagram.completed}/{diagram.total} done
            </span>
          )}
        </div>
      );
  }
}

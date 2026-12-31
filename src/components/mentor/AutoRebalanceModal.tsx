import { useEffect, useRef, useState } from "react";
import { RotateCcw, ArrowRight, Check, Pause, AlertCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { triggerHaptic } from "@/lib/haptics";
import { useSoundEffects } from "@/hooks/useSoundEffects";
import type { RebalanceProposal } from "@/lib/rebalance";

const WEEKDAY_PLURAL_BY_SHORT: Record<string, string> = {
  Sun: "Sundays",
  Mon: "Mondays",
  Tue: "Tuesdays",
  Wed: "Wednesdays",
  Thu: "Thursdays",
  Fri: "Fridays",
  Sat: "Saturdays",
};

function pluralWeekdayLabel(shortLabel: string): string {
  return WEEKDAY_PLURAL_BY_SHORT[shortLabel] ?? `${shortLabel}s`;
}

interface AutoRebalanceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  proposal: RebalanceProposal;
  onApplyProposal: (seriesId: string, newDays: number[]) => Promise<void>;
  onPauseRoutine?: (seriesId: string) => Promise<void>;
}

export function AutoRebalanceModal({
  open,
  onOpenChange,
  proposal,
  onApplyProposal,
  onPauseRoutine,
}: AutoRebalanceModalProps) {
  const { playSuccess, playError } = useSoundEffects();
  const [applying, setApplying] = useState(false);
  const [pausing, setPausing] = useState(false);
  const [reducing, setReducing] = useState(false);
  const [caveatOpen, setCaveatOpen] = useState(false);
  const [appliedMessage, setAppliedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCloseTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearCloseTimer();
    };
  }, []);

  useEffect(() => {
    if (!open) {
      clearCloseTimer();
      setApplying(false);
      setPausing(false);
      setReducing(false);
      setCaveatOpen(false);
      setAppliedMessage(null);
      setErrorMessage(null);
    }
  }, [open]);

  const isTrimMode = proposal.actionMode === "trim";
  const targetDays = isTrimMode
    ? proposal.currentDays.filter((d) => d !== proposal.fromDay).sort((a, b) => a - b)
    : proposal.currentDays
        .map((d) => (d === proposal.fromDay ? proposal.toDay : d))
        .sort((a, b) => a - b);

  const canReduce = !isTrimMode && proposal.currentDays.length > 1;
  const isBusy = applying || pausing || reducing;
  const isLocked = isBusy || Boolean(appliedMessage);
  const isEarlyClue = Boolean(
    proposal.isEarlyClue || proposal.evidenceTier === "early_clue",
  );

  const fromPct = Math.round(proposal.fromDayRate * 100);
  const toPct = Math.round(proposal.toDayRate * 100);
  const fromPlural = pluralWeekdayLabel(proposal.fromDayLabel);
  const toPlural = pluralWeekdayLabel(proposal.toDayLabel);
  const dayUnit = proposal.fromDaySample === 1 ? "day" : "days";

  const scheduleClose = () => {
    clearCloseTimer();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      onOpenChange(false);
    }, 1100);
  };

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isBusy) return;
    if (!nextOpen) {
      clearCloseTimer();
    }
    onOpenChange(nextOpen);
  };

  const handleApply = async () => {
    if (isLocked) return;
    setErrorMessage(null);
    setApplying(true);
    try {
      await onApplyProposal(proposal.seriesId, targetDays);
      triggerHaptic("success");
      playSuccess();
      setApplying(false);
      setAppliedMessage(
        isTrimMode
          ? `Removed ${proposal.fromDayLabel} from your routine (${targetDays.length} days a week).`
          : `Moved routine from ${proposal.fromDayLabel} to ${proposal.toDayLabel}.`,
      );
      scheduleClose();
    } catch {
      playError();
      setApplying(false);
      setErrorMessage("Could not update your routine right now. Try again in a moment.");
    }
  };

  const handlePause = async () => {
    if (!onPauseRoutine || isLocked) return;
    setErrorMessage(null);
    setPausing(true);
    try {
      await onPauseRoutine(proposal.seriesId);
      triggerHaptic("success");
      playSuccess();
      setPausing(false);
      setAppliedMessage("Routine paused for now. You can turn it back on in Tasks.");
      scheduleClose();
    } catch {
      playError();
      setPausing(false);
      setErrorMessage("Could not pause this routine right now. Try again in a moment.");
    }
  };

  const handleReduce = async () => {
    if (isLocked || !canReduce) return;
    setErrorMessage(null);
    setReducing(true);
    try {
      const reducedDays = proposal.currentDays
        .filter((d) => d !== proposal.fromDay)
        .sort((a, b) => a - b);
      await onApplyProposal(proposal.seriesId, reducedDays);
      triggerHaptic("success");
      playSuccess();
      setReducing(false);
      setAppliedMessage(`Dropped ${proposal.fromDayLabel} (${reducedDays.length} days a week).`);
      scheduleClose();
    } catch {
      playError();
      setReducing(false);
      setErrorMessage("Could not drop this day right now. Try again in a moment.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-[20px] p-5 sm:p-6">
        <DialogHeader className="text-left space-y-1.5 pr-10">
          <DialogTitle className="flex flex-wrap items-center gap-2 text-[17px] font-semibold leading-[1.25] tracking-normal text-foreground">
            <RotateCcw className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
            <span>Adjust routine days</span>
            {isEarlyClue && (
              <span className="text-[12px] font-medium text-muted-foreground rounded-[12px] bg-muted px-2 py-0.5 whitespace-nowrap">
                Early clue
              </span>
            )}
          </DialogTitle>
          <DialogDescription className="text-[13px] font-normal leading-[1.45] text-muted-foreground">
            Move or drop a lighter day.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-[12px] border border-border bg-muted/40 p-4 space-y-3 min-w-0">
          <p className="text-[15px] font-semibold text-foreground leading-[1.35] break-words">
            {proposal.questTitle}
          </p>

          <div className="flex items-stretch justify-center gap-2.5 sm:gap-3 py-0.5 text-[13px] min-w-0">
            <div className="text-center px-2.5 py-2.5 rounded-[12px] bg-card border border-border min-w-0 flex-1 flex flex-col justify-center">
              <div className="font-semibold text-foreground font-mono text-[14px] break-words">
                {proposal.fromDayLabel}
              </div>
              <div className="text-muted-foreground font-mono text-[12px] mt-0.5 break-words">
                {fromPct}% done
              </div>
            </div>

            <div className="flex items-center justify-center shrink-0">
              <ArrowRight className="size-4 text-muted-foreground" aria-hidden="true" />
            </div>

            <div className="text-center px-2.5 py-2.5 rounded-[12px] bg-card border border-foreground/35 min-w-0 flex-1 flex flex-col justify-center">
              <div className="font-semibold text-foreground font-mono text-[14px] break-words">
                {isTrimMode ? `${targetDays.length} days/wk` : proposal.toDayLabel}
              </div>
              <div className="text-muted-foreground font-mono text-[12px] mt-0.5 break-words">
                {isTrimMode
                  ? `${toPct}% other days`
                  : proposal.toDayRate >= 0
                    ? `${toPct}% ${proposal.toDaySource === "other-routines" ? "other" : "done"}`
                    : "Good fit"}
              </div>
            </div>
          </div>

          <p className="text-[13px] font-normal text-foreground/90 leading-[1.45] break-words">
            {isTrimMode
              ? `${fromPlural} sat at ${fromPct}% (${proposal.fromDaySample} ${dayUnit}). Dropping ${proposal.fromDayLabel} eases weekly load.`
              : proposal.toDaySource === "other-routines"
                ? `${fromPlural}: ${fromPct}% (${proposal.fromDaySample} ${dayUnit}) vs. ${toPlural}: ${toPct}% on other habits.`
                : `${fromPlural}: ${fromPct}% vs. ${toPlural}: ${toPct}%.`}
          </p>

          {proposal.caveat && (
            <div className="pt-2 border-t border-border/60 space-y-1.5">
              <button
                type="button"
                aria-expanded={caveatOpen}
                onClick={() => setCaveatOpen((prev) => !prev)}
                className="inline-flex min-h-[36px] relative before:absolute before:-inset-1 before:content-[''] items-center gap-1.5 rounded-[12px] border border-border bg-card px-3 py-1 text-[12px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{caveatOpen ? "Hide note" : "Room for error"}</span>
              </button>
              {caveatOpen && (
                <p className="text-[12px] font-normal text-muted-foreground leading-[1.45] break-words">
                  {proposal.caveat}
                </p>
              )}
            </div>
          )}
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="p-3 rounded-[12px] bg-destructive/10 border border-destructive/30 text-[13px] text-destructive flex items-center gap-2 font-medium"
          >
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        ) : appliedMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="p-3 rounded-[12px] bg-muted border border-border text-[13px] text-foreground flex items-center gap-2 font-medium"
          >
            <Check className="size-4 text-kinetic-ink shrink-0" aria-hidden="true" />
            <span>{appliedMessage}</span>
          </div>
        ) : null}

        <DialogFooter className="flex flex-col items-stretch gap-2.5">
          <Button
            type="button"
            onClick={() => void handleApply()}
            disabled={isLocked}
            className="w-full min-h-[44px] h-auto py-2 px-5 text-[14px] font-semibold tracking-normal rounded-[12px] bg-primary hover:bg-primary-hover text-primary-foreground whitespace-normal"
          >
            {applying
              ? "Updating…"
              : isTrimMode
                ? `Drop ${proposal.fromDayLabel}`
                : `Move to ${proposal.toDayLabel}`}
          </Button>

          {(canReduce || onPauseRoutine) && (
            <div
              className={
                canReduce && onPauseRoutine
                  ? "grid grid-cols-2 gap-2.5 w-full"
                  : "flex w-full"
              }
            >
              {canReduce && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleReduce()}
                  disabled={isLocked}
                  className="w-full min-h-[44px] h-auto py-2 px-3 text-[13px] font-medium tracking-normal rounded-[12px] whitespace-normal"
                >
                  {reducing ? "Dropping…" : `Drop ${proposal.fromDayLabel}`}
                </Button>
              )}
              {onPauseRoutine && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handlePause()}
                  disabled={isLocked}
                  className="w-full min-h-[44px] h-auto py-2 px-3 text-[13px] font-medium tracking-normal rounded-[12px] whitespace-normal gap-1.5"
                >
                  <Pause className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{pausing ? "Pausing…" : "Pause routine"}</span>
                </Button>
              )}
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

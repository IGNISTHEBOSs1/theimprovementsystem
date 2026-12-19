import { FormEvent, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { CalendarClock, Lock, Repeat, Target } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  addDaysToDateStr,
  inferCadenceFromDays,
  type CadencePreset,
} from "@/hooks/useDashboardData";
import { useSafeReducedMotion } from "@/lib/useSafeReducedMotion";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { cn } from "@/lib/utils";
import {
  getQuestRole,
  type Quest,
  type QuestPriority,
  type QuestRole,
} from "@/types/quest";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const PRIORITIES: QuestPriority[] = ["Essential", "Important", "Optional"];
const CADENCE_PRESETS: CadencePreset[] = [
  "Once",
  "Daily",
  "Weekdays",
  "Weekends",
  "Weekly",
  "Custom",
];

export interface EditTaskUpdates {
  title: string;
  role: QuestRole;
  priority: QuestPriority;
  linkedToGoal: boolean;
  goalName?: string;
  cadence: CadencePreset;
  customDays: number[];
  scheduledFor?: string | null;
}

interface EditTaskDialogProps {
  quest: Quest | null;
  open: boolean;
  saving: boolean;
  goalLabel?: string;
  focusAvailable: boolean;
  routineAvailable: boolean;
  todayWeekday?: number;
  todayStr?: string | null;
  onOpenChange: (open: boolean) => void;
  onSave: (questId: string, updates: EditTaskUpdates) => Promise<boolean>;
}

export function EditTaskDialog({
  quest,
  open,
  saving,
  goalLabel,
  focusAvailable,
  routineAvailable,
  todayWeekday,
  todayStr,
  onOpenChange,
  onSave,
}: EditTaskDialogProps) {
  const prefersReduced = useSafeReducedMotion();
  const [title, setTitle] = useState("");
  const [role, setRole] = useState<QuestRole>("routine");
  const [priority, setPriority] = useState<QuestPriority>("Important");
  const [linkedToGoal, setLinkedToGoal] = useState(false);
  const [cadence, setCadence] = useState<CadencePreset>("Once");
  const [customDays, setCustomDays] = useState<number[]>([]);
  const [scheduledFor, setScheduledFor] = useState<string>("");
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (!quest || !open) return;
    const initialRole = getQuestRole(quest);
    const inferred = inferCadenceFromDays(quest.recurrenceDays, todayWeekday);
    setTitle(quest.title);
    setRole(initialRole);
    setPriority(quest.priority);
    setLinkedToGoal(Boolean(quest.linkedToGoal));
    setCadence(inferred.cadence);
    setCustomDays(inferred.customDays);
    setScheduledFor(
      initialRole === "routine" && quest.scheduledFor && todayStr && quest.scheduledFor > todayStr
        ? quest.scheduledFor
        : "",
    );
    setErrorText(null);
  }, [quest, open, todayWeekday, todayStr]);

  if (!quest) return null;

  const originalRole = getQuestRole(quest);
  const canSelectFocus = originalRole === "focus" || focusAvailable;
  const canSelectRoutine = originalRole === "routine" || routineAvailable;
  const effectiveGoalLabel = goalLabel || quest.goalName;
  const cadenceInvalid = cadence === "Custom" && customDays.length === 0;
  const baseToday = todayStr || new Date().toISOString().slice(0, 10);
  const tomorrowDateStr = addDaysToDateStr(baseToday, 1);
  const plusTwoDateStr = addDaysToDateStr(baseToday, 2);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setErrorText("Enter a task title.");
      return;
    }
    if (cadenceInvalid) {
      setErrorText("Select at least one day for a custom schedule.");
      return;
    }
    setErrorText(null);
    const nextScheduledFor =
      role === "focus"
        ? null
        : scheduledFor && scheduledFor > baseToday
          ? scheduledFor
          : null;
    const ok = await onSave(quest.id, {
      title: trimmed,
      role,
      priority,
      linkedToGoal,
      goalName: linkedToGoal ? effectiveGoalLabel : undefined,
      cadence,
      customDays: cadence === "Custom" ? customDays : cadence === "Weekly" ? customDays : [],
      scheduledFor: nextScheduledFor,
    });
    if (ok) {
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!saving) onOpenChange(next); }}>
      <DialogContent className="sm:max-w-md rounded-[20px] p-5 sm:p-6 gap-4 isolate">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-foreground">
            Edit Task
          </DialogTitle>
          <DialogDescription className="text-[13px] text-muted-foreground">
            Update title, role, priority, goal link, or schedule.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {errorText && (
            <p role="alert" className="rounded-[12px] border border-foreground/30 bg-muted/60 px-3 py-2 text-[13px] font-medium text-foreground">
              {errorText}
            </p>
          )}

          {/* Title */}
          <div className="space-y-1.5">
            <Label htmlFor="edit-task-title" className="text-[13px] font-medium text-foreground">
              Task title
            </Label>
            <Input
              id="edit-task-title"
              value={title}
              disabled={saving}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errorText) setErrorText(null);
              }}
              placeholder="What needs your focus?"
              maxLength={120}
              className="min-h-[44px] h-11 rounded-[12px] border-border bg-card px-3.5 text-[15px] focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0"
              autoFocus
            />
          </div>

          {/* Role Segmented Control */}
          <div className="space-y-1.5">
            <Label className="text-[13px] font-medium text-foreground">Role</Label>
            <div
              className="grid grid-cols-2 gap-1 rounded-[12px] border border-border bg-muted p-1"
              role="radiogroup"
              aria-label="Task role"
            >
              {(["focus", "routine"] as const).map((optionRole) => {
                const isSelected = role === optionRole;
                const isAllowed = optionRole === "focus" ? canSelectFocus : canSelectRoutine;
                const disabledOption = saving || !isAllowed;
                const Icon = optionRole === "focus" ? Target : Repeat;
                const label = optionRole === "focus" ? "Primary Focus" : "Routine";

                return (
                  <button
                    key={optionRole}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={disabledOption}
                    onClick={() => {
                      setRole(optionRole);
                      if (optionRole === "focus") setScheduledFor("");
                    }}
                    className={cn(
                      "relative min-h-[44px] px-3 py-2 rounded-[12px] text-[13px] font-medium transition-colors z-10 flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]",
                      isSelected ? "text-foreground font-semibold" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {isSelected && (
                      <motion.div
                        layoutId="editTaskRoleSegment"
                        transition={prefersReduced ? { duration: 0.01 } : TIS_SPRINGS.snap}
                        className="absolute inset-0 rounded-[12px] bg-card border border-border z-[-1]"
                      />
                    )}
                    <Icon
                      className={cn("size-3.5 shrink-0", isSelected ? "text-kinetic-ink" : "text-muted-foreground")}
                      aria-hidden="true"
                    />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
            {(!canSelectFocus || !canSelectRoutine) && (
              <p className="text-[13px] text-muted-foreground px-0.5">
                {!canSelectFocus
                  ? "Today's 1 Primary Focus slot is already occupied."
                  : "All 5 routine slots are currently occupied."}
              </p>
            )}
          </div>

          {/* Goal Link */}
          {effectiveGoalLabel && (
            <label
              htmlFor="edit-task-linked-goal"
              className={cn(
                "flex items-center justify-between gap-2.5 min-h-[44px] px-3.5 py-3 rounded-[12px] border cursor-pointer transition-colors select-none",
                linkedToGoal
                  ? "border-primary/45 bg-primary/10"
                  : "border-border bg-muted/40 hover:bg-muted",
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <Checkbox
                  id="edit-task-linked-goal"
                  checked={linkedToGoal}
                  onCheckedChange={(checked) => setLinkedToGoal(checked === true)}
                  disabled={saving}
                  className="size-4.5 shrink-0"
                />
                <span className="text-[13px] text-foreground font-medium truncate">
                  {effectiveGoalLabel}
                </span>
              </div>
              <span className="text-[13px] text-muted-foreground shrink-0">
                {linkedToGoal ? "Linked" : "Not linked"}
              </span>
            </label>
          )}

          {/* Priority */}
          <div className="space-y-1.5">
            <Label className="text-[13px] font-medium text-foreground">Priority</Label>
            <ToggleGroup
              type="single"
              value={priority}
              onValueChange={(val) => {
                if (val) setPriority(val as QuestPriority);
              }}
              disabled={saving}
              className="flex-wrap justify-start gap-1.5"
              aria-label="Priority"
            >
              {PRIORITIES.map((level) => (
                <ToggleGroupItem
                  key={level}
                  value={level}
                  size="sm"
                  className="min-h-[44px] px-3.5 rounded-[12px] text-[13px] data-[state=on]:bg-primary/15 data-[state=on]:text-kinetic-ink data-[state=on]:border-primary/45 font-medium active:scale-[0.98]"
                >
                  {level}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          {/* Cadence */}
          <div className="space-y-2">
            <Label className="text-[13px] font-medium text-foreground">Schedule</Label>
            <ToggleGroup
              type="single"
              value={cadence}
              onValueChange={(val) => {
                if (val) {
                  setCadence(val as CadencePreset);
                  if (errorText) setErrorText(null);
                }
              }}
              disabled={saving}
              className="flex-wrap justify-start gap-1.5"
              aria-label="Schedule"
            >
              {CADENCE_PRESETS.map((preset) => (
                <ToggleGroupItem
                  key={preset}
                  value={preset}
                  size="sm"
                  className="min-h-[44px] px-3 rounded-[12px] text-[13px] data-[state=on]:bg-primary/15 data-[state=on]:text-kinetic-ink data-[state=on]:border-primary/45 font-medium active:scale-[0.98]"
                >
                  {preset}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>

            {cadence === "Custom" && (
              <ToggleGroup
                type="multiple"
                value={customDays.map(String)}
                onValueChange={(vals) => {
                  setCustomDays(vals.map(Number).sort((a, b) => a - b));
                  if (errorText) setErrorText(null);
                }}
                disabled={saving}
                className="flex-wrap justify-start gap-1.5 pt-1"
                aria-label="Repeat on which days"
              >
                {DAY_LABELS.map((label, i) => (
                  <ToggleGroupItem
                    key={i}
                    value={String(i)}
                    size="sm"
                    className="min-h-[44px] min-w-[44px] px-0 rounded-[12px] text-[13px] data-[state=on]:bg-primary/15 data-[state=on]:text-kinetic-ink data-[state=on]:border-primary/45 font-medium active:scale-[0.98]"
                  >
                    {label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
          </div>

          {/* Reschedule / Primary Lock Control */}
          <div className="space-y-2">
            <Label className="text-[13px] font-medium text-foreground">Scheduled Day</Label>
            {role === "focus" ? (
              <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-[12px] border border-border bg-muted/40 text-[13px] text-muted-foreground">
                <Lock className="size-3.5 text-foreground shrink-0" aria-hidden="true" />
                <span>Locked to today — Primary Focus cannot be rescheduled.</span>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: "Today", value: "" },
                    { label: "Tomorrow", value: tomorrowDateStr },
                    { label: "In 2 days", value: plusTwoDateStr },
                  ].map((option) => {
                    const active = scheduledFor === option.value;
                    return (
                      <button
                        key={option.label}
                        type="button"
                        disabled={saving}
                        onClick={() => setScheduledFor(option.value)}
                        className={cn(
                          "min-h-[44px] px-3 rounded-[12px] border text-[13px] font-medium transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          active
                            ? "border-primary bg-primary/15 text-foreground font-semibold"
                            : "border-border bg-muted/40 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                  <div className="inline-flex items-center gap-1.5 ml-auto">
                    <CalendarClock className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    <input
                      type="date"
                      value={scheduledFor}
                      min={baseToday}
                      disabled={saving}
                      onChange={(e) => {
                        const val = e.target.value;
                        setScheduledFor(val > baseToday ? val : "");
                      }}
                      aria-label="Choose custom schedule date"
                      className="h-[38px] rounded-[12px] border border-border/70 bg-background px-2.5 text-xs font-mono text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="pt-2 gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => onOpenChange(false)}
              className="min-h-[44px] rounded-[12px] whitespace-nowrap"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={saving}
              disabled={saving || !title.trim() || cadenceInvalid}
              className="min-h-[44px] rounded-[12px] whitespace-nowrap"
            >
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

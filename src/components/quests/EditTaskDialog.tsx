import { FormEvent, useEffect, useMemo, useState } from "react";
import { Check, Lock, Repeat, Target, Trash2 } from "lucide-react";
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
import { SegmentedControl } from "@/components/ui/segmented-control";
import { CadenceSlider } from "@/components/quests/CadenceSlider";
import {
  inferCadenceFromDays,
  type CadencePreset,
} from "@/hooks/useDashboardData";
import {
  buildScheduleDayPresets,
  formatScheduleDayHuman,
} from "@/lib/schedulePresets";
import { cn } from "@/lib/utils";
import {
  getQuestRole,
  type Quest,
  type QuestPriority,
  type QuestRole,
} from "@/types/quest";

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
  onDelete?: (quest: Quest) => void;
}

function defaultPriorityForRole(role: QuestRole): QuestPriority {
  return role === "focus" ? "Essential" : "Important";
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
  onDelete,
}: EditTaskDialogProps) {
  const [title, setTitle] = useState("");
  const [role, setRole] = useState<QuestRole>("routine");
  const [linkedToGoal, setLinkedToGoal] = useState(false);
  const [cadence, setCadence] = useState<CadencePreset>("Once");
  const [initialWasOnce, setInitialWasOnce] = useState(false);
  const [customDays, setCustomDays] = useState<number[]>([]);
  const [scheduledFor, setScheduledFor] = useState<string>("");
  const [errorText, setErrorText] = useState<string | null>(null);

  const baseToday = todayStr || new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (!quest || !open) return;
    const initialRole = getQuestRole(quest);
    const inferred = inferCadenceFromDays(quest.recurrenceDays, todayWeekday);
    setTitle(quest.title);
    setRole(initialRole);
    setLinkedToGoal(Boolean(quest.linkedToGoal));
    setCadence(inferred.cadence);
    setInitialWasOnce(inferred.cadence === "Once");
    setCustomDays(inferred.customDays);
    setScheduledFor(
      initialRole === "routine" && quest.scheduledFor && quest.scheduledFor > baseToday
        ? quest.scheduledFor
        : "",
    );
    setErrorText(null);
  }, [quest, open, todayWeekday, baseToday]);

  const schedulePresets = useMemo(
    () => buildScheduleDayPresets(baseToday, todayWeekday),
    [baseToday, todayWeekday],
  );

  if (!quest) return null;

  const originalRole = getQuestRole(quest);
  const canSelectFocus = originalRole === "focus" || focusAvailable;
  const canSelectRoutine = originalRole === "routine" || routineAvailable;
  const effectiveGoalLabel = goalLabel || quest.goalName;
  const cadenceInvalid =
    (cadence === "Custom" || cadence === "Weekly") && customDays.length === 0;

  const matchesPreset = schedulePresets.some((p) => p.dateStr === scheduledFor);
  const scheduledReadout = formatScheduleDayHuman(scheduledFor || null, baseToday);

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
      priority: defaultPriorityForRole(role),
      linkedToGoal,
      goalName: linkedToGoal ? effectiveGoalLabel : undefined,
      cadence,
      customDays: cadence === "Custom" || cadence === "Weekly" ? customDays : [],
      scheduledFor: nextScheduledFor,
    });
    if (ok) {
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!saving) onOpenChange(next); }}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-[20px] p-5 sm:p-6 gap-4 isolate">
        <DialogHeader>
          <DialogTitle className="text-[17px] font-semibold leading-snug text-foreground">
            Edit task
          </DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed text-muted-foreground">
            Update title, role, goal link, or schedule.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {errorText && (
            <p role="alert" className="rounded-[12px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-[13px] font-medium text-destructive">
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
              className="min-h-[44px] h-11 rounded-[12px] border-border bg-muted/40 px-3.5 text-[15px] focus:bg-background focus-visible:border-foreground/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0"
              autoFocus
            />
          </div>

          {/* Role Segmented Control (Unified Pill Slider) */}
          <div className="space-y-1.5">
            <Label className="text-[13px] font-medium text-foreground">Role</Label>
            <SegmentedControl
              kind="radiogroup"
              layoutId="editTaskRoleSegment"
              ariaLabel="Task role"
              value={role}
              onChange={(optionRole) => {
                setRole(optionRole);
                if (optionRole === "focus") setScheduledFor("");
              }}
              options={[
                {
                  value: "focus",
                  label: "Focus",
                  icon: <Target className="size-3.5 shrink-0" aria-hidden="true" />,
                  disabled: saving || !canSelectFocus,
                },
                {
                  value: "routine",
                  label: "Routine",
                  icon: <Repeat className="size-3.5 shrink-0" aria-hidden="true" />,
                  disabled: saving || !canSelectRoutine,
                },
              ]}
            />
            {(!canSelectFocus || !canSelectRoutine) && (
              <p className="text-[13px] text-muted-foreground px-0.5">
                {!canSelectFocus
                  ? "Today's 1 Focus slot is already occupied."
                  : "All 5 routine slots are currently occupied."}
              </p>
            )}
          </div>

          {/* Goal Link (30% neutral surface; 10% accent only inside checked tick) */}
          {effectiveGoalLabel && (
            <label
              htmlFor="edit-task-linked-goal"
              className={cn(
                "flex items-center justify-between gap-2.5 min-h-[44px] px-3.5 py-2.5 rounded-[12px] border cursor-pointer transition-colors select-none",
                linkedToGoal
                  ? "border-foreground/35 bg-muted/60"
                  : "border-border bg-muted/35 hover:bg-muted/60",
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
              <span className="text-[12px] font-mono text-muted-foreground shrink-0 whitespace-nowrap">
                {linkedToGoal ? "Linked" : "Not linked"}
              </span>
            </label>
          )}

          {/* Magnetic Cadence Slider */}
          <CadenceSlider
            cadence={cadence}
            customDays={customDays}
            includeOnce={role === "focus" || initialWasOnce}
            label="Repeat"
            disabled={saving}
            onChange={(nextCadence, nextDays) => {
              setCadence(nextCadence);
              setCustomDays(nextDays);
              if (errorText) setErrorText(null);
            }}
          />

          {/* Natural Reschedule Presets / Primary Lock Control */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-[13px] font-medium text-foreground">Do it</Label>
              {role === "routine" && (
                <span className="text-[12px] font-mono font-medium text-muted-foreground tabular-nums">
                  {scheduledReadout}
                </span>
              )}
            </div>

            {role === "focus" ? (
              <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-[12px] border border-border bg-muted/40 text-[13px] text-muted-foreground">
                <Lock className="size-3.5 text-foreground shrink-0" aria-hidden="true" />
                <span>Stays pinned to today.</span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Move routine to another day">
                {schedulePresets.map((option) => {
                  const active = scheduledFor === option.dateStr;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={saving}
                      onClick={() => setScheduledFor(option.dateStr)}
                      className={cn(
                        "min-h-[44px] px-3.5 rounded-[12px] border text-[13px] font-medium transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active
                          ? "border-foreground/50 bg-muted text-foreground font-semibold"
                          : "border-border bg-muted/35 text-muted-foreground hover:text-foreground hover:bg-muted/60",
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
                {scheduledFor && !matchesPreset && (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={true}
                    disabled={saving}
                    onClick={() => setScheduledFor(scheduledFor)}
                    className="min-h-[44px] px-3.5 rounded-[12px] border border-foreground/50 bg-muted text-foreground font-semibold text-[13px] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {scheduledReadout}
                  </button>
                )}
              </div>
            )}
          </div>

          <DialogFooter className="pt-2 flex flex-col items-stretch gap-3">
            <div className="grid grid-cols-2 gap-2.5 w-full">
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
                className="min-h-[44px] rounded-[12px] gap-1.5 whitespace-nowrap"
              >
                {!saving && <Check className="size-4 shrink-0" aria-hidden="true" />}
                <span>Save changes</span>
              </Button>
            </div>

            {onDelete && (
              <div className="pt-2.5 border-t border-border/70">
                <Button
                  type="button"
                  variant="destructive"
                  disabled={saving}
                  onClick={() => {
                    onOpenChange(false);
                    onDelete(quest);
                  }}
                  className="w-full min-h-[44px] rounded-[12px] whitespace-nowrap gap-1.5"
                >
                  <Trash2 className="size-4 shrink-0" aria-hidden="true" />
                  <span>Delete task</span>
                </Button>
              </div>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import { FormEvent, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Repeat, Settings2, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import type { QuestPriority, QuestRole } from "@/types/quest";
import type { CadencePreset } from "@/hooks/useDashboardData";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const PRIORITIES: QuestPriority[] = ["Essential", "Important", "Optional"];
const CADENCE_PRESETS: CadencePreset[] = ["Once", "Daily", "Weekdays", "Weekends", "Weekly", "Custom"];

interface TodaysCommitmentProps {
  committing: boolean;
  onCommit: (
    commitment: string,
    linkedToGoal: boolean,
    cadence: CadencePreset,
    customDays: number[],
    priority: QuestPriority,
    role: QuestRole,
  ) => void;
  onCancel?: () => void;
  goalLabel?: string;
  initialRole?: QuestRole;
  initialValues?: { title: string; priority: QuestPriority; linkedToGoal: boolean; role?: QuestRole };
  completedGoalQuests?: number;
  horizonDays?: number;
  focusAvailable?: boolean;
  routineAvailable?: boolean;
}

export function TodaysCommitment({
  committing,
  onCommit,
  onCancel,
  goalLabel,
  initialRole,
  initialValues,
  completedGoalQuests = 0,
  horizonDays = 90,
  focusAvailable = true,
  routineAvailable = true,
}: TodaysCommitmentProps) {
  const [commitment, setCommitment] = useState(initialValues?.title ?? "");
  const requestedRole = initialRole ?? initialValues?.role;
  const defaultRole: QuestRole =
    requestedRole === "focus" && !focusAvailable && routineAvailable
      ? "routine"
      : requestedRole === "routine" && !routineAvailable && focusAvailable
        ? "focus"
        : requestedRole ?? (focusAvailable ? "focus" : "routine");
  const [role, setRole] = useState<QuestRole>(defaultRole);
  const [linkedToGoal, setLinkedToGoal] = useState(initialValues?.linkedToGoal ?? Boolean(goalLabel));
  const [showOptions, setShowOptions] = useState(Boolean(initialValues && initialValues.priority !== "Essential"));

  const [cadence, setCadence] = useState<CadencePreset>(
    defaultRole === "routine" ? "Daily" : "Once",
  );
  const [customDays, setCustomDays] = useState<number[]>([]);
  const [priority, setPriority] = useState<QuestPriority>(
    initialValues?.priority ?? (defaultRole === "focus" ? "Essential" : "Important"),
  );

  const handleRoleChange = (newRole: QuestRole) => {
    setRole(newRole);
    if (newRole === "focus") {
      setCadence("Once");
      setPriority("Essential");
    } else {
      setCadence("Daily");
      setPriority("Important");
    }
  };

  const toggleCustomDay = (day: number) => {
    setCustomDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()));
  };

  const cadenceInvalid = showOptions && cadence === "Custom" && customDays.length === 0;
  const roleUnavailable =
    (role === "focus" && !focusAvailable) || (role === "routine" && !routineAvailable);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!commitment.trim() || committing || cadenceInvalid || roleUnavailable) return;
    onCommit(
      commitment.trim(),
      linkedToGoal,
      showOptions ? cadence : role === "routine" ? "Daily" : "Once",
      showOptions ? customDays : [],
      showOptions ? priority : role === "focus" ? "Essential" : "Important",
      role,
    );
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={TIS_SPRINGS.settle}
      className="milled-slab rounded-2xl p-5 sm:p-6 shadow-[var(--shadow-card)] space-y-5"
      aria-labelledby="todays-commitment-heading"
      onKeyDown={(e) => {
        if (e.key === "Escape" && onCancel && !committing) {
          e.preventDefault();
          onCancel();
        }
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="todays-commitment-heading" className="text-xl font-bold tracking-tight text-foreground">
          New Task
        </h2>
        <span className="text-[12px] font-mono font-medium text-muted-foreground">
          {role === "focus" ? "1 Focus slot" : "Max 5 routines"}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {/* 1. HERO TASK INPUT */}
        <div>
          <Input
            id="commitment-title"
            name="title"
            autoComplete="off"
            value={commitment}
            onChange={(event) => setCommitment(event.target.value)}
            placeholder="What needs your focus today?"
            aria-label="Task title"
            disabled={committing}
            className="h-12 bg-background text-[15px] font-medium px-4 rounded-[12px] border-border focus-visible:ring-2 focus-visible:ring-ring focus-visible:border-primary"
            autoFocus
          />
        </div>

        {/* 2. SEGMENTED CONTROL */}
        <div
          className="grid grid-cols-2 gap-1 rounded-[12px] border border-border bg-muted p-1"
          role="radiogroup"
          aria-label="Task type"
        >
          {(["focus", "routine"] as const).map((optionRole) => {
            const isSelected = role === optionRole;
            const isAvailable = optionRole === "focus" ? focusAvailable : routineAvailable;
            const disabledOption = committing || (!isAvailable && !isSelected);
            const Icon = optionRole === "focus" ? Target : Repeat;
            const title = optionRole === "focus" ? "Primary Focus" : "Routine";

            return (
              <button
                key={optionRole}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={disabledOption}
                onClick={() => handleRoleChange(optionRole)}
                className={cn(
                  "relative min-h-[44px] px-3 py-2 rounded-[12px] text-[13px] sm:text-[15px] font-medium tracking-tight transition-colors z-10 flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]",
                  isSelected ? "text-foreground font-semibold" : "text-muted-foreground hover:text-foreground",
                  disabledOption && "opacity-45 cursor-not-allowed",
                )}
              >
                {isSelected && (
                  <motion.div
                    layoutId="newTaskRoleSegment"
                    transition={TIS_SPRINGS.settle}
                    className="absolute inset-0 rounded-[12px] bg-card border border-border z-[-1]"
                  />
                )}
                <Icon className={cn("size-4 shrink-0", isSelected ? "text-kinetic-ink" : "text-muted-foreground")} aria-hidden="true" />
                <span className="truncate">{title}</span>
              </button>
            );
          })}
        </div>

        {roleUnavailable && (
          <p className="text-[13px] font-medium text-muted-foreground px-1">
            {role === "focus"
              ? "Today's focus slot is already set."
              : "All 5 daily routine slots are full."}
          </p>
        )}

        {/* 3. GOAL LINK TOGGLE ROW */}
        {goalLabel && (
          <label
            htmlFor="linked-to-goal"
            className={cn(
              "flex items-center justify-between gap-2.5 px-3.5 py-2.5 min-h-[44px] rounded-[12px] border cursor-pointer transition-colors select-none",
              linkedToGoal
                ? "border-primary/40 bg-primary/10"
                : "border-border bg-muted/40 hover:bg-muted",
            )}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <Checkbox
                id="linked-to-goal"
                checked={linkedToGoal}
                onCheckedChange={(checked) => setLinkedToGoal(checked === true)}
                disabled={committing}
                className="size-4.5 shrink-0"
              />
              <span className="text-[13px] text-foreground font-medium truncate">
                {goalLabel}
              </span>
            </div>
            {linkedToGoal && (
              <span className="text-[12px] font-mono font-semibold text-kinetic-ink shrink-0 tabular-nums">
                Step #{completedGoalQuests + 1}/{horizonDays}
              </span>
            )}
          </label>
        )}

        {/* 4. COLLAPSIBLE SCHEDULE & PRIORITY */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowOptions((v) => !v)}
            disabled={committing}
            className="w-full flex items-center justify-between gap-2 px-1 py-1.5 text-[13px] transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg cursor-pointer"
            aria-expanded={showOptions}
          >
            <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
              <Settings2 className="size-3.5" aria-hidden="true" />
              <span>{priority} · {cadence}</span>
            </span>
            <span className="font-medium text-kinetic-ink whitespace-nowrap">
              {showOptions ? "Done" : "Customize"}
            </span>
          </button>

          <AnimatePresence initial={false}>
            {showOptions && (
              <motion.div
                initial={{ opacity: 0, y: -6, scaleY: 0.96 }}
                animate={{ opacity: 1, y: 0, scaleY: 1 }}
                exit={{ opacity: 0, y: -6, scaleY: 0.96 }}
                transition={TIS_SPRINGS.settle}
                className="origin-top isolate"
              >
                <div className="pt-3 space-y-3.5 rounded-xl border border-border/70 recessed-track p-4 text-[13px] mt-2">
                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
                    <span className="w-16 font-medium text-muted-foreground shrink-0">Priority</span>
                    <ToggleGroup
                      type="single"
                      value={priority}
                      onValueChange={(val) => {
                        if (val) setPriority(val as QuestPriority);
                      }}
                      disabled={committing}
                      className="flex-wrap justify-start gap-1.5"
                      aria-label="Priority"
                    >
                      {PRIORITIES.map((level) => (
                        <ToggleGroupItem
                          key={level}
                          value={level}
                          size="sm"
                          className="min-h-[44px] px-3 text-[13px] rounded-[12px] data-[state=on]:bg-primary/15 data-[state=on]:text-kinetic-ink data-[state=on]:border-primary/40 font-medium active:scale-[0.98]"
                        >
                          {level}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </div>

                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
                    <span className="w-16 font-medium text-muted-foreground shrink-0">Cadence</span>
                    <ToggleGroup
                      type="single"
                      value={cadence}
                      onValueChange={(val) => {
                        if (val) setCadence(val as CadencePreset);
                      }}
                      disabled={committing}
                      className="flex-wrap justify-start gap-1.5"
                      aria-label="Cadence"
                    >
                      {CADENCE_PRESETS.map((preset) => (
                        <ToggleGroupItem
                          key={preset}
                          value={preset}
                          size="sm"
                          className="min-h-[44px] px-3 text-[13px] rounded-[12px] data-[state=on]:bg-primary/15 data-[state=on]:text-kinetic-ink data-[state=on]:border-primary/40 font-medium active:scale-[0.98]"
                        >
                          {preset}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </div>

                  {cadence === "Custom" && (
                    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
                      <span className="w-16 font-medium text-muted-foreground shrink-0">Days</span>
                      <ToggleGroup
                        type="multiple"
                        value={customDays.map(String)}
                        onValueChange={(vals) => setCustomDays(vals.map(Number).sort())}
                        disabled={committing}
                        className="flex-wrap justify-start gap-1.5"
                        aria-label="Repeat on which days"
                      >
                        {DAY_LABELS.map((label, i) => (
                          <ToggleGroupItem
                            key={i}
                            value={String(i)}
                            size="sm"
                            className="min-h-[44px] min-w-[44px] px-0 text-[13px] rounded-[12px] data-[state=on]:bg-primary/15 data-[state=on]:text-kinetic-ink data-[state=on]:border-primary/40 font-medium active:scale-[0.98]"
                          >
                            {label}
                          </ToggleGroupItem>
                        ))}
                      </ToggleGroup>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ACTION BUTTONS */}
        <div className="pt-2 flex items-center gap-3">
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={committing}
              className="min-h-[44px] px-5 py-2.5 font-medium tracking-tight rounded-[12px] text-[13px] sm:text-[15px] transition-colors duration-150 active:scale-[0.98]"
            >
              Cancel
            </Button>
          )}
          <Button
            type="submit"
            className="flex-1 min-h-[44px] px-5 py-2.5 font-medium tracking-tight rounded-[12px] text-[13px] sm:text-[15px] bg-primary hover:bg-primary-hover text-primary-foreground transition-colors duration-150 active:scale-[0.98]"
            disabled={committing || !commitment.trim() || cadenceInvalid || roleUnavailable}
          >
            {committing ? "Saving…" : role === "focus" ? "Set Primary Focus" : "Add Routine"}
            {!committing && <ArrowRight className="size-4 ml-1.5" aria-hidden="true" />}
          </Button>
        </div>
      </form>
    </motion.section>
  );
}

import { FormEvent, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ChevronDown, Repeat, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { CadenceSlider, formatCadenceSummary } from "@/components/quests/CadenceSlider";
import { getTaskPresetsForGoal } from "@/lib/goalDomain";
import { soundEngine } from "@/hooks/useSoundEffects";
import { triggerHaptic } from "@/lib/haptics";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { cn } from "@/lib/utils";
import type { QuestPriority, QuestRole } from "@/types/quest";
import type { CadencePreset } from "@/hooks/useDashboardData";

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
  embedded?: boolean;
}

function defaultPriorityForRole(role: QuestRole): QuestPriority {
  return role === "focus" ? "Essential" : "Important";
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
  embedded = false,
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
  const [showFocusSchedule, setShowFocusSchedule] = useState(false);

  const [cadence, setCadence] = useState<CadencePreset>(
    defaultRole === "routine" ? "Daily" : "Once",
  );
  const [customDays, setCustomDays] = useState<number[]>([]);

  const handleRoleChange = (newRole: QuestRole) => {
    setRole(newRole);
    setCustomDays([]);
    if (newRole === "focus") {
      setCadence("Once");
      setShowFocusSchedule(false);
    } else {
      setCadence("Daily");
    }
  };

  const handleCadenceChange = (nextCadence: CadencePreset, nextDays: number[]) => {
    setCadence(nextCadence);
    setCustomDays(nextDays);
  };

  const cadenceVisible = role === "routine" || showFocusSchedule;
  const presets = getTaskPresetsForGoal(role, goalLabel);
  const cadenceInvalid =
    cadenceVisible &&
    (cadence === "Custom" || cadence === "Weekly") &&
    customDays.length === 0;
  const roleUnavailable =
    (role === "focus" && !focusAvailable) || (role === "routine" && !routineAvailable);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!commitment.trim() || committing || cadenceInvalid || roleUnavailable) return;
    const finalCadence: CadencePreset = cadenceVisible
      ? cadence
      : "Once";
    const finalCustomDays =
      cadenceVisible && (finalCadence === "Custom" || finalCadence === "Weekly")
        ? customDays
        : [];
    onCommit(
      commitment.trim(),
      linkedToGoal,
      finalCadence,
      finalCustomDays,
      defaultPriorityForRole(role),
      role,
    );
  };

  const Wrapper = embedded ? "div" : motion.section;
  const wrapperProps = embedded
    ? {
        className: "space-y-5",
        "aria-labelledby": "todays-commitment-heading",
        onKeyDown: (e: React.KeyboardEvent) => {
          if (e.key === "Escape" && onCancel && !committing) {
            e.preventDefault();
            onCancel();
          }
        },
      }
    : {
        initial: { opacity: 0, y: 10 },
        animate: { opacity: 1, y: 0 },
        transition: TIS_SPRINGS.settle,
        className: "rounded-[20px] border border-border bg-card p-5 sm:p-6 space-y-5",
        "aria-labelledby": "todays-commitment-heading",
        onKeyDown: (e: React.KeyboardEvent) => {
          if (e.key === "Escape" && onCancel && !committing) {
            e.preventDefault();
            onCancel();
          }
        },
      };

  return (
    <Wrapper {...wrapperProps}>
      <div className={cn("flex items-center justify-between gap-3", embedded && "pr-11")}>
        <h2 id="todays-commitment-heading" className="text-[18px] font-semibold tracking-tight text-foreground">
          New task
        </h2>
        <span className="text-[12px] font-mono font-medium text-muted-foreground tabular-nums whitespace-nowrap">
          {role === "focus" ? "1 focus slot" : "Up to 5 routines"}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {/* 1. HERO TASK INPUT */}
        <div className="space-y-2.5">
          <Input
            id="commitment-title"
            name="title"
            autoComplete="off"
            value={commitment}
            onChange={(event) => setCommitment(event.target.value)}
            placeholder={
              role === "focus"
                ? "What needs your focus today?"
                : "Name a small daily routine"
            }
            aria-label="Task title"
            disabled={committing}
            className="h-12 bg-muted/40 text-[15px] font-medium px-4 rounded-[12px] border-border focus:bg-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0 focus-visible:border-foreground/50"
            autoFocus
          />

          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label={role === "focus" ? "Focus ideas" : "Routine ideas"}
          >
            {presets.map((preset) => {
              const isSelected = commitment.trim().toLowerCase() === preset.toLowerCase();
              return (
                <button
                  key={`${role}-${preset}`}
                  type="button"
                  disabled={committing}
                  onClick={() => {
                    soundEngine.playTap();
                    triggerHaptic("selection");
                    setCommitment(preset);
                  }}
                  className={cn(
                    "min-h-[44px] px-3.5 rounded-[12px] border text-[13px] font-medium transition-colors cursor-pointer active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-45 disabled:cursor-not-allowed",
                    isSelected
                      ? "border-foreground/50 bg-muted text-foreground font-semibold"
                      : "border-border bg-muted/35 text-muted-foreground hover:text-foreground hover:bg-muted/60",
                  )}
                >
                  {preset}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. SEGMENTED CONTROL (Unified Pill Slider) */}
        <SegmentedControl
          kind="radiogroup"
          layoutId="newTaskRoleSegment"
          ariaLabel="Task type"
          value={role}
          onChange={handleRoleChange}
          options={[
            {
              value: "focus",
              label: "Focus",
              icon: <Target className="size-4 shrink-0" aria-hidden="true" />,
              disabled: committing || (!focusAvailable && role !== "focus"),
            },
            {
              value: "routine",
              label: "Routine",
              icon: <Repeat className="size-4 shrink-0" aria-hidden="true" />,
              disabled: committing || (!routineAvailable && role !== "routine"),
            },
          ]}
        />

        {roleUnavailable && (
          <p className="text-[13px] font-medium text-muted-foreground px-1">
            {role === "focus"
              ? "Today's focus slot is already set."
              : "All 5 daily routine slots are full."}
          </p>
        )}

        {/* 3. GOAL LINK TOGGLE ROW (30% neutral card surface, 10% accent inside checkbox only) */}
        {goalLabel && (
          <label
            htmlFor="linked-to-goal"
            className={cn(
              "flex items-center justify-between gap-2.5 px-3.5 py-2.5 min-h-[44px] rounded-[12px] border cursor-pointer transition-colors select-none",
              linkedToGoal
                ? "border-foreground/35 bg-muted/60"
                : "border-border bg-muted/35 hover:bg-muted/60",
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
              <span className="text-[12px] font-mono font-medium text-muted-foreground shrink-0 tabular-nums whitespace-nowrap">
                Step {completedGoalQuests + 1}/{horizonDays}
              </span>
            )}
          </label>
        )}

        {/* 4. SCHEDULE — Magnetic slider for Routines; enclosed disclosure for Focus */}
        {role === "routine" ? (
          <CadenceSlider
            cadence={cadence}
            customDays={customDays}
            disabled={committing}
            onChange={handleCadenceChange}
          />
        ) : (
          <div className="space-y-3">
            <Button
              type="button"
              variant="outline"
              disabled={committing}
              onClick={() => setShowFocusSchedule((v) => !v)}
              aria-expanded={showFocusSchedule}
              className="w-full min-h-[44px] px-3.5 rounded-[12px] border border-border bg-muted/40 hover:bg-muted flex items-center justify-between text-[13px] font-medium text-foreground whitespace-nowrap"
            >
              <span className="flex items-center gap-2 truncate">
                <Repeat className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span>{formatCadenceSummary(cadence, customDays)}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-muted-foreground shrink-0">
                <span>{showFocusSchedule ? "Done" : "Repeat"}</span>
                <ChevronDown
                  className={cn(
                    "size-3.5 transition-transform duration-150",
                    showFocusSchedule && "rotate-180",
                  )}
                  aria-hidden="true"
                />
              </span>
            </Button>

            <AnimatePresence initial={false}>
              {showFocusSchedule && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={TIS_SPRINGS.settle}
                >
                  <CadenceSlider
                    cadence={cadence}
                    customDays={customDays}
                    includeOnce
                    hideHeader
                    disabled={committing}
                    onChange={handleCadenceChange}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* ACTION BUTTONS */}
        <div className="pt-1 flex items-center gap-2.5">
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={committing}
              className="min-h-[44px] px-5 rounded-[12px] text-[14px] font-medium whitespace-nowrap"
            >
              Cancel
            </Button>
          )}
          <Button
            type="submit"
            loading={committing}
            className="flex-1 min-h-[44px] px-5 rounded-[12px] text-[14px] font-semibold bg-primary hover:bg-primary-hover text-primary-foreground whitespace-nowrap"
            disabled={committing || !commitment.trim() || cadenceInvalid || roleUnavailable}
          >
            {committing ? "Saving…" : role === "focus" ? "Set primary focus" : "Add routine"}
            {!committing && <ArrowRight className="size-4 ml-1.5 shrink-0" aria-hidden="true" />}
          </Button>
        </div>
      </form>
    </Wrapper>
  );
}

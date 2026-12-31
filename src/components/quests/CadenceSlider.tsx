import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, ChevronDown } from "lucide-react";
import {
  MagneticSlider,
  type MagneticSliderOption,
} from "@/components/ui/magnetic-slider";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { CadencePreset } from "@/hooks/useDashboardData";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { cn } from "@/lib/utils";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type SliderCadence = "Once" | "Daily" | "Weekdays" | "ThreePerWeek" | "Weekends";

const ROUTINE_OPTIONS: readonly MagneticSliderOption<SliderCadence>[] = [
  { value: "Daily", label: "Daily", readout: "Every day" },
  { value: "Weekdays", label: "Mon–Fri", readout: "Mon–Fri" },
  { value: "ThreePerWeek", label: "3× / wk", readout: "Mon, Wed, Fri" },
  { value: "Weekends", label: "Wknd", readout: "Sat & Sun" },
];

const WITH_ONCE_OPTIONS: readonly MagneticSliderOption<SliderCadence>[] = [
  { value: "Once", label: "Today", readout: "Today only" },
  { value: "Daily", label: "Daily", readout: "Every day" },
  { value: "Weekdays", label: "M–F", readout: "Mon–Fri" },
  { value: "ThreePerWeek", label: "3×/wk", readout: "Mon, Wed, Fri" },
  { value: "Weekends", label: "Wknd", readout: "Sat & Sun" },
];

export function formatCadenceSummary(
  cadence: CadencePreset,
  customDays: number[] = [],
): string {
  switch (cadence) {
    case "Once":
      return "Today only";
    case "Daily":
      return "Every day";
    case "Weekdays":
      return "Mon–Fri";
    case "ThreePerWeek":
      return "Mon, Wed, Fri";
    case "Weekends":
      return "Sat & Sun";
    case "Weekly":
    case "Custom": {
      if (customDays.length === 0) return "Pick days";
      const sorted = Array.from(new Set(customDays)).sort((a, b) => a - b);
      if (sorted.length === 7) return "Every day";
      return sorted.map((d) => DAY_LABELS[d]).join(", ");
    }
  }
}

function isSliderCadence(cadence: CadencePreset): cadence is SliderCadence {
  return (
    cadence === "Once" ||
    cadence === "Daily" ||
    cadence === "Weekdays" ||
    cadence === "ThreePerWeek" ||
    cadence === "Weekends"
  );
}

interface CadenceSliderProps {
  cadence: CadencePreset;
  customDays: number[];
  includeOnce?: boolean;
  label?: string;
  hideHeader?: boolean;
  disabled?: boolean;
  onChange: (cadence: CadencePreset, customDays: number[]) => void;
  className?: string;
}

export function CadenceSlider({
  cadence,
  customDays,
  includeOnce = false,
  label = "Repeat",
  hideHeader = false,
  disabled = false,
  onChange,
  className,
}: CadenceSliderProps) {
  const isCustomActive = cadence === "Custom" || cadence === "Weekly";
  const [showCustomDays, setShowCustomDays] = useState(isCustomActive);

  useEffect(() => {
    if (isCustomActive) {
      setShowCustomDays(true);
    }
  }, [isCustomActive]);

  const options = includeOnce ? WITH_ONCE_OPTIONS : ROUTINE_OPTIONS;
  const sliderValue: SliderCadence | null =
    !isCustomActive && isSliderCadence(cadence)
      ? includeOnce || cadence !== "Once"
        ? cadence
        : null
      : null;

  const readout = formatCadenceSummary(cadence, customDays);

  const handleSliderChange = (next: SliderCadence) => {
    setShowCustomDays(false);
    onChange(next, []);
  };

  const handleTogglePickDays = () => {
    if (showCustomDays) {
      setShowCustomDays(false);
      // If leaving Pick days with zero days picked, restore the role's default.
      if (isCustomActive && customDays.length === 0) {
        onChange(includeOnce ? "Once" : "Daily", []);
      }
      return;
    }
    setShowCustomDays(true);
  };

  const handleDaysChange = (vals: string[]) => {
    const sorted = vals.map(Number).sort((a, b) => a - b);
    onChange("Custom", sorted);
  };

  return (
    <div className={cn("space-y-1", className)}>
      <MagneticSlider
        options={options}
        value={sliderValue}
        onChange={handleSliderChange}
        label={hideHeader ? undefined : label}
        readout={hideHeader ? "" : readout}
        ariaLabel={hideHeader ? readout : label}
        disabled={disabled}
        dimmed={isCustomActive}
      />

      <div className="flex items-center justify-end">
        <Button
          type="button"
          variant={isCustomActive ? "secondary" : "outline"}
          size="sm"
          disabled={disabled}
          onClick={handleTogglePickDays}
          aria-expanded={showCustomDays}
          className="min-h-[44px] px-3.5 rounded-[12px] border border-border bg-muted/40 hover:bg-muted text-[13px] font-medium gap-1.5 text-foreground whitespace-nowrap"
        >
          <CalendarDays className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{showCustomDays ? "Hide days" : "Pick days"}</span>
          <ChevronDown
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground transition-transform duration-150",
              showCustomDays && "rotate-180",
            )}
            aria-hidden="true"
          />
        </Button>
      </div>

      <AnimatePresence initial={false}>
        {showCustomDays && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={TIS_SPRINGS.settle}
            className="pt-0.5"
          >
            <ToggleGroup
              type="multiple"
              value={customDays.map(String)}
              onValueChange={handleDaysChange}
              disabled={disabled}
              className="grid grid-cols-7 gap-1.5 w-full"
              aria-label="Repeat on which days"
            >
              {DAY_LABELS.map((dayLabel, i) => (
                <ToggleGroupItem
                  key={dayLabel}
                  value={String(i)}
                  size="sm"
                  className="min-h-[44px] w-full px-0 text-[12px] rounded-[12px] border border-border bg-muted/40 text-muted-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:border-primary font-medium active:scale-[0.98]"
                >
                  {dayLabel.slice(0, 2)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

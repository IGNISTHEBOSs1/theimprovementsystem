import { useState, useRef, useEffect, useMemo } from "react";
import { ChevronDown, Search, Check, Globe, Compass } from "lucide-react";
import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetHeader,
  BottomSheetTitle,
} from "@/components/ui/bottom-sheet";
import { cn } from "@/lib/utils";
import { triggerHaptic } from "@/lib/haptics";

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
  group?: string;
}

interface InUiSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  sheetTitle?: string;
  recommendedValues?: string[];
  disabled?: boolean;
  className?: string;
}

export function InUiSelect({
  value,
  onChange,
  options,
  placeholder = "Select an option…",
  searchPlaceholder = "Search…",
  sheetTitle = "Choose option",
  disabled = false,
  className,
}: InUiSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery("");
      return;
    }
    const isCoarsePointer =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(pointer: coarse)").matches;
    if (!isCoarsePointer) {
      const id = window.setTimeout(() => searchInputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
  }, [isOpen]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    if (!searchQuery.trim()) return options;
    const query = searchQuery.toLowerCase();
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(query) ||
        opt.value.toLowerCase().includes(query) ||
        (opt.group && opt.group.toLowerCase().includes(query)),
    );
  }, [options, searchQuery]);

  const groupedOptions = useMemo(() => {
    const groups: Record<string, SelectOption[]> = {};
    for (const opt of filteredOptions) {
      const g = opt.group || "Options";
      if (!groups[g]) groups[g] = [];
      groups[g].push(opt);
    }
    return Object.entries(groups);
  }, [filteredOptions]);

  const handleSelect = (val: string) => {
    triggerHaptic.light();
    onChange(val);
    setIsOpen(false);
  };

  const openSheet = () => {
    if (disabled) return;
    triggerHaptic.light();
    setSearchQuery("");
    setIsOpen(true);
  };

  return (
    <div className={cn("relative w-full select-none", className)}>
      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        onClick={openSheet}
        className={cn(
          "w-full min-h-[44px] px-3.5 py-2 rounded-[12px] border border-border bg-muted/40",
          "flex items-center justify-between gap-2 text-[14px] text-foreground whitespace-nowrap",
          "focus:border-foreground/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          "cursor-pointer active:scale-[0.99] transition-colors",
          isOpen && "border-foreground/50 bg-muted",
          disabled && "bg-muted text-muted-foreground cursor-not-allowed",
        )}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          <Globe className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
          {selectedOption ? (
            <span className="font-medium text-foreground truncate">{selectedOption.label}</span>
          ) : (
            <span className="text-muted-foreground truncate">{placeholder}</span>
          )}
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 text-muted-foreground shrink-0 transition-transform duration-200",
            isOpen && "rotate-180 text-foreground",
          )}
          aria-hidden="true"
        />
      </button>

      {/* Bottom Sheet Picker */}
      <BottomSheet open={isOpen} onOpenChange={setIsOpen}>
        <BottomSheetContent
          closeLabel={`Close ${sheetTitle.toLowerCase()} picker`}
          className="h-[78dvh] max-h-[600px] overflow-hidden gap-3.5"
        >
          <BottomSheetHeader>
            <BottomSheetTitle>{sheetTitle}</BottomSheetTitle>
            <BottomSheetDescription className="sr-only">
              Search and pick an option from the list.
            </BottomSheetDescription>
          </BottomSheetHeader>

          {/* Search Filter */}
          <div className="relative shrink-0">
            <Search
              className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              aria-label={searchPlaceholder}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className={cn(
                "w-full min-h-[44px] pl-10 pr-3 rounded-[12px] text-[14px]",
                "border border-border bg-muted text-foreground placeholder:text-muted-foreground",
                "focus-visible:outline-none focus-visible:border-foreground/50 focus-visible:ring-2 focus-visible:ring-ring",
              )}
            />
          </div>

          {/* Scrollable List Container */}
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain space-y-3 pr-0.5">
            {filteredOptions.length === 0 ? (
              <div className="py-8 text-center text-[13px] text-muted-foreground">
                No matching region found.
              </div>
            ) : (
              groupedOptions.map(([groupName, groupItems]) => (
                <div key={groupName} className="space-y-1 min-w-0">
                  <div className="px-2.5 py-1 text-[12px] font-mono font-medium text-muted-foreground flex items-center gap-1.5">
                    {groupName === "Recommended" && (
                      <Compass className="h-3.5 w-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                    )}
                    <span>{groupName}</span>
                  </div>

                  <div className="grid grid-cols-1 gap-1 min-w-0">
                    {groupItems.map((opt) => {
                      const isSelected = opt.value === value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleSelect(opt.value)}
                          className={cn(
                            "w-full min-w-0 min-h-[44px] flex items-center justify-between gap-2 rounded-[12px] px-3 py-2 text-left text-[14px] whitespace-nowrap transition-colors cursor-pointer active:scale-[0.98]",
                            isSelected
                              ? "bg-muted border border-border text-foreground font-semibold"
                              : "text-foreground hover:bg-muted/60 border border-transparent",
                          )}
                        >
                          <span className="truncate flex-1 min-w-0">{opt.label}</span>
                          {isSelected && (
                            <Check className="h-4 w-4 text-kinetic-ink shrink-0 stroke-[2.5]" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </BottomSheetContent>
      </BottomSheet>
    </div>
  );
}

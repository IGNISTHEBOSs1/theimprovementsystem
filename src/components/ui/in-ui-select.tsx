// src/components/ui/in-ui-select.tsx
import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Search, Check, Globe, Compass } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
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
  recommendedValues?: string[];
  disabled?: boolean;
  className?: string;
}

interface DropdownRect {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  openAbove: boolean;
}

export function InUiSelect({
  value,
  onChange,
  options,
  placeholder = "Select an option…",
  searchPlaceholder = "Search…",
  disabled = false,
  className,
}: InUiSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [menuRect, setMenuRect] = useState<DropdownRect | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 16;
    const spaceAbove = rect.top - 16;
    const openAbove = spaceBelow < 220 && spaceAbove > spaceBelow;
    const availableSpace = Math.max(180, openAbove ? spaceAbove : spaceBelow);
    const maxHeight = Math.min(288, availableSpace);
    const width = Math.min(rect.width, window.innerWidth - 32);
    const left = Math.max(16, Math.min(rect.left, window.innerWidth - width - 16));
    const top = openAbove ? Math.max(16, rect.top - maxHeight - 6) : rect.bottom + 6;
    setMenuRect({ top, left, width, maxHeight, openAbove });
  }, []);

  // Close on outside click & keep anchored during scroll/resize
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      updateMenuPosition();
      document.addEventListener("mousedown", handleOutsideClick);
      window.addEventListener("resize", updateMenuPosition);
      window.addEventListener("scroll", updateMenuPosition, true);
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [isOpen, updateMenuPosition]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    if (!searchQuery.trim()) return options;
    const query = searchQuery.toLowerCase();
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(query) ||
        opt.value.toLowerCase().includes(query) ||
        (opt.group && opt.group.toLowerCase().includes(query))
    );
  }, [options, searchQuery]);

  // Group filtered options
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
    setSearchQuery("");
  };

  const toggleDropdown = () => {
    if (disabled) return;
    triggerHaptic.light();
    if (!isOpen) {
      updateMenuPosition();
      setSearchQuery("");
    }
    setIsOpen((prev) => !prev);
  };

  const dropdownPortal =
    typeof document !== "undefined"
      ? createPortal(
          <AnimatePresence>
            {isOpen && menuRect && (
              <motion.div
                ref={menuRef}
                role="dialog"
                aria-label="Choose option"
                initial={{ opacity: 0, y: menuRect.openAbove ? -6 : 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: menuRect.openAbove ? -4 : 4, scale: 0.98 }}
                transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                style={{
                  position: "fixed",
                  top: menuRect.top,
                  left: menuRect.left,
                  width: menuRect.width,
                  maxHeight: menuRect.maxHeight,
                }}
                className={cn(
                  "z-[60] isolate rounded-[20px] border border-border bg-card shadow-elevated",
                  "overflow-hidden p-2.5 space-y-2 flex flex-col"
                )}
              >
                {/* Search Filter Header */}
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
                      "focus-visible:outline-none focus-visible:border-foreground/50 focus-visible:ring-2 focus-visible:ring-ring"
                    )}
                  />
                </div>

                {/* Scrollable List Container */}
                <div className="flex-1 overflow-y-auto overflow-x-hidden space-y-2.5 min-w-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {filteredOptions.length === 0 ? (
                    <div className="py-5 text-center text-[13px] text-muted-foreground">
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
                                    : "text-foreground hover:bg-muted/60 border border-transparent"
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
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <div ref={containerRef} className={cn("relative w-full select-none", className)}>
      {/* Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-expanded={isOpen}
        onClick={toggleDropdown}
        className={cn(
          "w-full min-h-[44px] px-3.5 py-2 rounded-[12px] border border-border bg-muted/40",
          "flex items-center justify-between gap-2 text-[14px] text-foreground whitespace-nowrap",
          "focus:border-foreground/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          "cursor-pointer active:scale-[0.99] transition-colors",
          isOpen && "border-foreground/50 bg-muted",
          disabled && "bg-muted text-muted-foreground cursor-not-allowed"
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
            isOpen && "rotate-180 text-foreground"
          )}
          aria-hidden="true"
        />
      </button>

      {dropdownPortal}
    </div>
  );
}

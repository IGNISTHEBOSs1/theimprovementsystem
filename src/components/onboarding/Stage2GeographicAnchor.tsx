// src/components/onboarding/Stage2GeographicAnchor.tsx
import React, { useState, useMemo, useRef, useEffect } from "react";
import { Search, Globe, Clock, Check, ChevronDown, X } from "lucide-react";
import { Keyboard } from "@capacitor/keyboard";
import { isCapacitorNative } from "@/services/otaUpdateService";
import { OnboardingGlobe } from "./OnboardingGlobe";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";
import { WORLD_COUNTRIES, CountryEntry } from "./countriesData";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Stage2Props {
  country: string;
  countryCode: string;
  timezone: string;
  coordinates: [number, number];
  onChange: (data: {
    country: string;
    countryCode: string;
    timezone: string;
    utcOffset: string;
    coordinates: [number, number];
  }) => void;
  onNext: () => void;
  onBack: () => void;
}

const COUNTRIES = WORLD_COUNTRIES;

export function Stage2GeographicAnchor({
  country,
  coordinates,
  onChange,
  onNext,
  onBack,
}: Stage2Props) {
  const [searchQuery, setSearchQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  // Auto-detect matching timezone on initial mount if not yet bound
  useEffect(() => {
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected) {
        const match = COUNTRIES.find(
          (c) => c.timezone === detected || detected.includes(c.code) || detected.includes(c.name),
        );
        if (match && match.name !== country) {
          onChange({
            country: match.name,
            countryCode: match.code,
            timezone: match.timezone,
            utcOffset: match.utcOffset,
            coordinates: match.coords,
          });
        }
      }
    } catch {
      // Fallback to default
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Outside click listener to dismiss in-UI dropdown
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    if (dropdownOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
      document.addEventListener("touchstart", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
    };
  }, [dropdownOpen]);

  const filteredCountries = useMemo(() => {
    if (!searchQuery.trim()) return COUNTRIES;
    const q = searchQuery.toLowerCase();
    return COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.timezone.toLowerCase().includes(q) ||
        c.utcOffset.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [filteredCountries.length, searchQuery]);

  const handleSelectCountry = (c: CountryEntry) => {
    triggerHaptic.medium();
    soundEngine.playConfirmation();
    onChange({
      country: c.name,
      countryCode: c.code,
      timezone: c.timezone,
      utcOffset: c.utcOffset,
      coordinates: c.coords,
    });
    setDropdownOpen(false);
    setSearchQuery("");
    if (isCapacitorNative()) {
      Keyboard.hide().catch(() => {});
    }
  };

  const handleGlobeLocationSelect = (coords: [number, number]) => {
    triggerHaptic.medium();
    soundEngine.playConfirmation();
    const [lat, lng] = coords;
    let bestDist = Infinity;
    let bestCountry = COUNTRIES[0];

    for (const c of COUNTRIES) {
      const [cLat, cLng] = c.coords;
      const dLat = ((lat - cLat) * Math.PI) / 180;
      const dLng = ((lng - cLng) * Math.PI) / 180;
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((lat * Math.PI) / 180) *
          Math.cos((cLat * Math.PI) / 180) *
          Math.sin(dLng / 2) *
          Math.sin(dLng / 2);
      const dist = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      if (dist < bestDist) {
        bestDist = dist;
        bestCountry = c;
      }
    }

    onChange({
      country: bestCountry.name,
      countryCode: bestCountry.code,
      timezone: bestCountry.timezone,
      utcOffset: bestCountry.utcOffset,
      coordinates: bestCountry.coords,
    });
  };

  return (
    <div className="flex-1 flex flex-col gap-4 min-w-0">
      <div className="space-y-1.5">
        <h2 className="text-xl sm:text-2xl font-bold text-foreground leading-snug text-balance">
          Where are you operating from?
        </h2>
        <p className="text-[13px] sm:text-sm text-muted-foreground leading-relaxed text-pretty">
          Calibrates your local day rollover and daily focus windows. Tap earth or search below.
        </p>
      </div>

      {/* In-UI Searchable Region Combobox */}
      <div ref={dropdownRef} className="relative z-30">
        <label htmlFor="country-search-input" className="sr-only">
          Search country or timezone
        </label>
        <div className="relative flex items-center">
          <Search
            className="absolute left-3.5 size-4 text-muted-foreground pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="country-search-input"
            aria-label="Search country or timezone"
            aria-expanded={dropdownOpen}
            aria-controls="country-listbox"
            role="combobox"
            type="text"
            enterKeyHint="done"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setDropdownOpen(true);
            }}
            onFocus={() => setDropdownOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setDropdownOpen(true);
                setHighlightedIndex((prev) =>
                  Math.min(Math.max(0, filteredCountries.length - 1), prev + 1),
                );
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setHighlightedIndex((prev) => Math.max(0, prev - 1));
              } else if (e.key === "Escape") {
                setDropdownOpen(false);
              } else if (e.key === "Enter") {
                if (dropdownOpen && filteredCountries[highlightedIndex]) {
                  e.preventDefault();
                  handleSelectCountry(filteredCountries[highlightedIndex]);
                } else {
                  if (isCapacitorNative()) {
                    Keyboard.hide().catch(() => {});
                  }
                  (e.target as HTMLInputElement).blur();
                }
              }
            }}
            placeholder="Search country or timezone..."
            className="w-full h-12 rounded-[12px] border border-border bg-muted/50 pl-10 pr-20 text-[13px] sm:text-[15px] text-foreground placeholder:text-muted-foreground focus:bg-card focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
          />
          <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center">
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setDropdownOpen(true);
                }}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-[12px]"
                aria-label="Clear search"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setDropdownOpen((prev) => !prev)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-[12px]"
              aria-label="Toggle region list"
            >
              <ChevronDown
                className={cn(
                  "size-4 transition-transform motion-reduce:transform-none",
                  dropdownOpen && "rotate-180",
                )}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {dropdownOpen && (
          <div
            id="country-listbox"
            role="listbox"
            className="absolute top-[calc(100%+8px)] left-0 right-0 z-50 max-h-56 overflow-y-auto rounded-[20px] border border-border bg-card p-1.5 space-y-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {filteredCountries.length === 0 ? (
              <div className="p-3.5 text-center text-[13px] text-muted-foreground">
                No matching region found.
              </div>
            ) : (
              filteredCountries.map((c, idx) => {
                const isSelected = c.name === country;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={`${c.name}-${c.timezone}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelectCountry(c)}
                    className={cn(
                      "w-full min-h-[44px] flex items-center justify-between rounded-[12px] px-3.5 py-2 text-left text-[13px] transition-[background-color,transform] cursor-pointer active:scale-[0.985] disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                      isSelected
                        ? "bg-kinetic/10 text-foreground font-semibold ring-1 ring-kinetic/40"
                        : isHighlighted
                          ? "bg-muted/75 text-foreground"
                          : "text-foreground hover:bg-muted/55",
                    )}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="text-sm leading-none shrink-0">{c.flag}</span>
                      <span className="truncate">{c.name}</span>
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-[12px] text-muted-foreground tabular-nums">
                        {c.utcOffset}
                      </span>
                      {isSelected && (
                        <span className="size-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                          <Check className="size-2.5 stroke-[3]" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* 3D Tactile Interactive Globe with Natural Earth 110m Coastlines */}
      <div className="relative rounded-[20px] border border-border p-2 bg-card overflow-hidden">
        <OnboardingGlobe
          targetCoordinates={coordinates}
          onCoordinatesChange={handleGlobeLocationSelect}
        />
      </div>

      {/* Soft Grouped Telemetry Readout */}
      <div className="grid grid-cols-2 gap-3 rounded-[20px] border border-border bg-card p-3.5 text-[13px]">
        <div className="space-y-0.5 min-w-0">
          <span className="text-[13px] text-muted-foreground flex items-center gap-1.5 font-medium">
            <Globe className="size-3.5 text-kinetic-ink" aria-hidden="true" /> Active Anchor
          </span>
          <p className="font-semibold text-foreground truncate">{country || "Unassigned"}</p>
        </div>
        <div className="space-y-0.5">
          <span className="text-[13px] text-muted-foreground flex items-center gap-1.5 font-medium">
            <Clock className="size-3.5 text-kinetic-ink" aria-hidden="true" /> Day Rollover
          </span>
          <p className="font-semibold text-foreground">
            Midnight (<span className="font-mono tabular-nums">00:00</span> Local)
          </p>
        </div>
      </div>

      <div className="flex gap-3 mt-auto pt-2">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          onClick={() => {
            triggerHaptic.light();
            soundEngine.playNavigation();
            onBack();
          }}
          className="min-h-[48px] px-5 rounded-[12px]"
        >
          Back
        </Button>
        <Button
          type="button"
          size="lg"
          disabled={!country}
          onClick={() => {
            triggerHaptic.heavy();
            soundEngine.playNavigation();
            onNext();
          }}
          className="flex-1 min-h-[48px] rounded-2xl text-sm font-semibold"
        >
          Confirm Location
        </Button>
      </div>
    </div>
  );
}

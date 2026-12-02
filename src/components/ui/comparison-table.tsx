import * as React from "react";
import { RiCheckLine, RiCloseLine, RiArrowRightLine } from "@remixicon/react";
import { ChevronDown, Minus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SystemLogo } from "@/components/branding/Logo";
import { cn } from "@/lib/utils";

type ComparisonRow = {
  basis: string;
  subBasis?: string;
  otherText: string;
  kineticText: string;
};

const comparisons: ComparisonRow[] = [
  {
    basis: "The Day 4–5 slip",
    subBasis: "When life gets in the way",
    otherText: "Threatens a Day 0 reset—pushing fake checkmarks just to prevent guilt",
    kineticText: "±10% buffer absorbs off-days so you never have to fake a log",
  },
  {
    basis: "Daily task load & flexibility",
    subBasis: "Focus vs. noise",
    otherText: "Endless 15–20 item lists where everything feels overdue",
    kineticText: "1 locked Primary Focus + up to 5 Routines you can pause or reschedule",
  },
  {
    basis: "Core metric of progress",
    subBasis: "Honest work vs. empty numbers",
    otherText: "Static binary streak counters & attendance badges",
    kineticText: "Day-step trajectory & 7-day pace across 30-day (free) or 90-day cycles",
  },
  {
    basis: "Storage & pricing",
    subBasis: "Simplicity & data handling",
    otherText: "Core limits paywalled behind ad-supported trackers",
    kineticText: "Hybrid Storage · Free 30-day core · Zero ad tracking",
  },
];

interface ComparisonTableProps {
  onSelectPlan?: (planName: string) => void;
}

export default function ComparisonTable({ onSelectPlan }: ComparisonTableProps) {
  const [expandedRows, setExpandedRows] = React.useState<Record<string, boolean>>({});

  const toggleRow = (basis: string) => {
    setExpandedRows((prev) => ({
      ...prev,
      [basis]: !prev[basis],
    }));
  };

  return (
    <section
      id="comparison-section"
      className="flex w-full justify-center bg-transparent px-4 sm:px-6 md:px-8 py-12 sm:py-16 text-foreground"
    >
      <div className="mx-auto w-full max-w-5xl">
        <div className="mb-6 sm:mb-8 max-w-2xl">
          <Badge
            variant="outline"
            className="mb-3 px-3 py-1 text-xs border-border bg-card text-muted-foreground"
          >
            Side-by-Side Comparison
          </Badge>

          <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-foreground">
            Honest consistency instead of Day-5 fake checkmarks
          </h2>

          <p className="mt-2 text-sm text-muted-foreground leading-relaxed max-w-xl">
            Streak counters punish a single busy day until logging becomes about sparing yourself the reset. Kinetic separates one non-negotiable Focus from reschedulable routines.
          </p>
        </div>

        {/* ── MOBILE VIEW: ACCORDION (< 768px) ── */}
        <div className="block md:hidden space-y-2.5">
          {comparisons.map((row) => {
            const isExpanded = Boolean(expandedRows[row.basis]);
            return (
              <div
                key={row.basis}
                className="rounded-2xl border border-border bg-card overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleRow(row.basis)}
                  className="w-full p-4 flex items-center justify-between text-left font-semibold text-sm text-foreground transition-colors hover:bg-muted/30"
                  aria-expanded={isExpanded}
                >
                  <span>{row.basis}</span>
                  <ChevronDown
                    className={cn(
                      "size-4 text-muted-foreground transition-transform duration-200 shrink-0 ml-2",
                      isExpanded && "rotate-180"
                    )}
                  />
                </button>

                {isExpanded && (
                  <div className="px-4 pb-4 pt-2 border-t border-border/70 space-y-2.5">
                    <div className="p-3 rounded-xl bg-muted/40">
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="flex size-4 items-center justify-center rounded bg-muted text-muted-foreground shrink-0">
                          <RiCloseLine className="size-3" aria-hidden />
                        </span>
                        <span className="text-xs font-semibold text-muted-foreground">
                          Typical Streak Apps
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground leading-snug">
                        {row.otherText}
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-background border border-border">
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="flex size-4 items-center justify-center rounded bg-foreground text-background shrink-0">
                          <RiCheckLine className="size-3 stroke-[2.5]" aria-hidden />
                        </span>
                        <span className="text-xs font-semibold text-foreground">
                          Kinetic
                        </span>
                      </div>
                      <p className="text-xs font-medium text-foreground leading-snug">
                        {row.kineticText}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          <div className="pt-2">
            <Button
              size="default"
              className="w-full min-h-[44px] rounded-xl bg-cobalt hover:bg-cobalt-hover text-cobalt-ink text-xs font-semibold"
              onClick={() => onSelectPlan?.("Kinetic")}
            >
              <span>Start Free</span>
              <RiArrowRightLine className="size-4 ml-1.5" />
            </Button>
          </div>
        </div>

        {/* ── DESKTOP VIEW: CLEAN 3-COLUMN MATRIX (>= 768px) ── */}
        <div className="hidden md:block">
          <div className="overflow-x-auto rounded-2xl border border-border bg-card">
            <Table className="table-fixed w-full text-sm">
              <TableHeader>
                <TableRow className="hover:bg-transparent border-b border-border bg-muted/20">
                  <TableHead className="w-[34%] border-b border-border bg-transparent align-bottom p-4">
                    <span className="text-xs font-semibold text-muted-foreground">
                      Comparison Area
                    </span>
                  </TableHead>

                  <TableHead className="w-[33%] border-b border-border text-center align-bottom p-4 bg-transparent">
                    <div className="flex flex-col items-center gap-1.5 py-1">
                      <div className="size-8 rounded-xl bg-muted border border-border flex items-center justify-center text-muted-foreground">
                        <Minus className="size-4" aria-hidden="true" />
                      </div>
                      <span className="text-sm font-display font-semibold text-muted-foreground">
                        Typical Streak Apps
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Reset-Driven Checklists
                      </span>
                    </div>
                  </TableHead>

                  <TableHead className="w-[33%] border-b border-border text-center align-bottom p-4 bg-muted/30 border-l border-border">
                    <div className="flex flex-col items-center gap-1.5 py-1">
                      <div className="p-1.5 rounded-xl bg-card border border-border">
                        <SystemLogo size={22} />
                      </div>
                      <span className="text-sm font-display font-bold text-foreground">
                        Kinetic
                      </span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-kinetic/10 text-kinetic border border-kinetic/25">
                        Locked Focus · Flex Routines
                      </span>
                    </div>
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {comparisons.map((row) => (
                  <TableRow
                    key={row.basis}
                    className="hover:bg-muted/30 border-b border-border/50 transition-colors"
                  >
                    {/* Basis Column */}
                    <TableCell className="py-3 px-3 sm:px-4 align-top sm:align-middle">
                      <p className="font-semibold text-xs sm:text-sm text-foreground leading-snug">
                        {row.basis}
                      </p>
                      {row.subBasis && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {row.subBasis}
                        </p>
                      )}
                    </TableCell>

                    {/* Other Habit Apps Column */}
                    <TableCell className="py-3 px-2.5 sm:px-3 text-center sm:text-left align-top sm:align-middle">
                      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-1.5 sm:gap-2">
                        <span className="flex size-4 sm:size-5 items-center justify-center rounded bg-muted/70 text-muted-foreground shrink-0 mt-0.5 shadow-xs">
                          <RiCloseLine className="size-3 sm:size-3.5" aria-hidden />
                        </span>
                        <span className="text-xs text-muted-foreground leading-snug">
                          {row.otherText}
                        </span>
                      </div>
                    </TableCell>

                    {/* Kinetic Column (Highlighted Glass Column) */}
                    <TableCell className="py-3 px-2.5 sm:px-3 text-center sm:text-left align-top sm:align-middle bg-muted/20 border-l border-border/60">
                      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-1.5 sm:gap-2">
                        <span className="flex size-4 sm:size-5 items-center justify-center rounded bg-foreground text-background shadow-xs shrink-0 mt-0.5">
                          <RiCheckLine className="size-3 sm:size-3.5 stroke-[2.5]" aria-hidden />
                        </span>
                        <span className="text-xs font-semibold text-foreground leading-snug">
                          {row.kineticText}
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}

                {/* Bottom CTA Action Row */}
                <TableRow className="hover:bg-transparent">
                  <TableCell className="py-4 px-3 sm:px-4" />
                  <TableCell className="py-4 px-2.5 sm:px-4 text-center align-middle">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled
                      className="w-full text-xs font-display font-medium h-8 sm:h-9 opacity-40 cursor-not-allowed text-muted-foreground border-border/60"
                    >
                      <span>Static Streaks</span>
                    </Button>
                  </TableCell>
                  <TableCell className="py-4 px-4 text-center align-middle bg-muted/20 border-l border-border">
                    <Button
                      size="sm"
                      className="w-full min-h-[40px] rounded-xl bg-cobalt hover:bg-cobalt-hover text-cobalt-ink text-xs font-semibold active:scale-[0.98]"
                      onClick={() => onSelectPlan?.("Kinetic")}
                    >
                      <span>Start Free</span>
                      <RiArrowRightLine className="size-3.5 ml-1.5 inline" />
                    </Button>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
    </section>
  );
}

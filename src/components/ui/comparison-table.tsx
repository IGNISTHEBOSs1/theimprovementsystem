import * as React from "react";
import {
  RiCheckLine,
  RiCloseLine,
  RiArrowRightLine,
} from "@remixicon/react";
import { Flame } from "lucide-react";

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
import { AtmosphericLift, MysteriousClipReveal } from "@/components/motion";

type ComparisonRow = {
  basis: string;
  subBasis?: string;
  otherText: string;
  kineticText: string;
};

// 4 high-signal, punchy comparison criteria (reduced basis for instant clarity on both mobile and PC)
const comparisons: ComparisonRow[] = [
  {
    basis: "When life happens (missed day)",
    subBasis: "Illness, late flights, emergencies",
    otherText: "Resets streak to Day 0 (guilt & churn)",
    kineticText: "±10% trajectory buffer absorbs it (vector unbroken)",
  },
  {
    basis: "Daily task load",
    subBasis: "Cognitive overhead & willpower",
    otherText: "Endless 15–20 item checklist overwhelm",
    kineticText: "Strict 1 Focus + 2 Routines (<2 min execution)",
  },
  {
    basis: "Core metric of progress",
    subBasis: "Static count vs cumulative pace",
    otherText: "Static binary streak counters",
    kineticText: "Buffered 90-day goal trajectory",
  },
  {
    basis: "Data & portability",
    subBasis: "Cloud sync & export",
    otherText: "Cloud lock-in or data harvesting",
    kineticText: "Private cloud sync + JSON export anytime",
  },
];

interface ComparisonTableProps {
  onSelectPlan?: (planName: string) => void;
}

export default function ComparisonTable({ onSelectPlan }: ComparisonTableProps) {
  return (
    <section id="comparison-section" className="flex w-full justify-center bg-transparent px-3.5 sm:px-6 md:px-8 py-12 sm:py-20 text-foreground relative z-10">
      <div className="mx-auto w-full max-w-5xl">
        <div className="mb-6 sm:mb-8 max-w-2xl text-left">
          <AtmosphericLift yOffset={14}>
            <p className="text-xs font-mono font-semibold text-muted-foreground tracking-widest uppercase mb-2">
              Comparison
            </p>
          </AtmosphericLift>

          <MysteriousClipReveal direction="horizontal" duration={0.8} showLaserGlint={true}>
            <h2 className="text-2xl sm:text-4xl font-display font-bold tracking-tight text-foreground">
              A different way to stay consistent
            </h2>
          </MysteriousClipReveal>

          <AtmosphericLift yOffset={14} delay={0.15}>
            <p className="mt-2 text-[13px] sm:text-sm text-muted-foreground leading-relaxed max-w-xl">
              See how a buffered goal compares to a rigid daily streak counter.
            </p>
          </AtmosphericLift>
        </div>

        {/* ── MOBILE VIEW: SIDE-BY-SIDE TICK & CROSS COMPARISON ── */}
        <div className="block sm:hidden">
          {/* Header Legend */}
          <div className="grid grid-cols-2 gap-2 mb-3 px-1">
            <div className="flex items-center gap-1.5 text-[12px] font-display text-muted-foreground">
              <span className="flex size-4 items-center justify-center rounded bg-muted/80 text-muted-foreground shrink-0 shadow-xs">
                <RiCloseLine className="size-3" aria-hidden />
              </span>
              <span>Conventional Apps</span>
            </div>
            <div className="flex items-center gap-1.5 text-[12px] font-display font-semibold text-foreground">
              <span className="flex size-4 items-center justify-center rounded bg-foreground text-background shrink-0 shadow-xs">
                <RiCheckLine className="size-3 stroke-[2.5]" aria-hidden />
              </span>
              <span>Kinetic</span>
            </div>
          </div>

          {/* Mobile Comparison Cards with Side-by-Side Tick & Cross */}
          <div className="space-y-3">
            {comparisons.map((row) => (
              <div
                key={row.basis}
                className="p-3.5 rounded-[20px] border border-foreground/15 dark:border-foreground/10 bg-card/75 backdrop-blur-xl shadow-elevated kinetic-specular-box"
              >
                <div className="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-foreground/10 dark:border-foreground/5">
                  <span className="font-semibold text-xs text-foreground">
                    {row.basis}
                  </span>
                  {row.subBasis && (
                    <span className="text-[12px] text-muted-foreground font-mono shrink-0">
                      {row.subBasis}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  {/* Conventional Apps: Cross ✗ */}
                  <div className="p-2.5 rounded-xl border border-foreground/10 dark:border-foreground/5 bg-muted/40 flex flex-col gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="flex size-4 items-center justify-center rounded bg-muted text-muted-foreground shrink-0">
                        <RiCloseLine className="size-3" aria-hidden />
                      </span>
                      <span className="text-[12px] font-mono text-muted-foreground">
                        Static Streaks
                      </span>
                    </div>
                    <span className="text-[12px] text-muted-foreground leading-snug">
                      {row.otherText}
                    </span>
                  </div>

                  {/* Kinetic: Tick ✓ */}
                  <div className="p-2.5 rounded-xl border border-foreground/20 dark:border-foreground/15 bg-foreground/[0.06] dark:bg-foreground/[0.04] flex flex-col gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="flex size-4 items-center justify-center rounded bg-foreground text-background shrink-0">
                        <RiCheckLine className="size-3 stroke-[2.5]" aria-hidden />
                      </span>
                      <span className="text-[12px] font-mono font-bold text-foreground">
                        Trajectory Engine
                      </span>
                    </div>
                    <span className="text-[12px] font-semibold text-foreground leading-snug">
                      {row.kineticText}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Mobile CTA */}
          <div className="mt-5">
            <Button
              size="sm"
              variant="default"
              data-cuelume-press="press"
              data-cuelume-release="release"
              data-cuelume-hover="tick"
              className="w-full min-h-[44px] text-xs font-display font-semibold shadow-elevated bg-foreground text-background hover:bg-foreground/90 active:scale-[0.98] rounded-[12px] group whitespace-nowrap"
              onClick={() => onSelectPlan?.("Kinetic")}
            >
              <span>Start My 90 Days</span>
              <RiArrowRightLine className="size-3.5 ml-1.5 transition-transform duration-200 group-hover:translate-x-1" />
            </Button>
          </div>
        </div>

        {/* ── DESKTOP VIEW: CLEAN 3-COLUMN SIDE-BY-SIDE MATRIX (LIQUID FROSTED GLASS) ── */}
        <div className="hidden sm:block relative">
          <div className="overflow-x-auto rounded-[20px] border border-foreground/20 dark:border-foreground/15 bg-card/60 dark:bg-card/45 backdrop-blur-xl shadow-elevated kinetic-specular-box transition-colors duration-300">
            <Table className="table-fixed w-full text-xs sm:text-sm">
              <TableHeader>
                <TableRow className="hover:bg-transparent border-b border-foreground/15 dark:border-foreground/10 bg-foreground/[0.04] dark:bg-foreground/[0.02]">
                  {/* Left Column: Basis */}
                  <TableHead className="w-[38%] border-b border-foreground/15 dark:border-foreground/10 bg-transparent align-bottom p-3.5 sm:p-4 text-left">
                    <span className="inline-block text-xs font-mono font-bold tracking-wider text-muted-foreground uppercase">
                      Basis of Design
                    </span>
                  </TableHead>

                  {/* Middle Column: Other Habit Apps */}
                  <TableHead className="w-[31%] border-b border-foreground/15 dark:border-foreground/10 text-left align-bottom p-3.5 sm:p-4 bg-transparent">
                    <div className="flex flex-col items-start gap-1.5 py-1">
                      <div className="size-7 sm:size-8 rounded-xl bg-muted/60 border border-foreground/15 dark:border-foreground/10 flex items-center justify-center text-muted-foreground backdrop-blur-md">
                        <Flame className="size-3.5 sm:size-4 text-muted-foreground" aria-hidden="true" />
                      </div>
                      <span className="text-xs sm:text-sm font-display font-semibold text-muted-foreground">
                        Other Habit Apps
                      </span>
                      <span className="text-[12px] font-mono text-muted-foreground">
                        Static Streaks
                      </span>
                    </div>
                  </TableHead>

                  {/* Right Column: Kinetic */}
                  <TableHead className="w-[31%] border-b border-foreground/15 dark:border-foreground/10 text-left align-bottom p-3.5 sm:p-4 bg-foreground/[0.06] dark:bg-foreground/[0.04] border-l border-foreground/15 dark:border-foreground/10">
                    <div className="flex flex-col items-start gap-1.5 py-1">
                      <div className="p-1 rounded-xl bg-card/80 border border-foreground/20 backdrop-blur-md">
                        <SystemLogo size={24} />
                      </div>
                      <span className="text-xs sm:text-sm font-display font-bold text-foreground">
                        Kinetic
                      </span>
                      <span className="text-[12px] font-mono font-bold tracking-wider uppercase px-2.5 py-0.5 rounded bg-foreground text-background">
                        Trajectory Engine
                      </span>
                    </div>
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {comparisons.map((row) => (
                  <TableRow
                    key={row.basis}
                    className="hover:bg-foreground/[0.04] dark:hover:bg-foreground/[0.02] border-b border-foreground/10 dark:border-foreground/[0.06] transition-colors"
                  >
                    {/* Basis Column */}
                    <TableCell className="py-3 px-3 sm:px-4 align-top sm:align-middle text-left">
                      <p className="font-semibold text-xs sm:text-sm text-foreground leading-snug">
                        {row.basis}
                      </p>
                      {row.subBasis && (
                        <p className="text-[12px] text-muted-foreground font-mono mt-0.5">
                          {row.subBasis}
                        </p>
                      )}
                    </TableCell>

                    {/* Other Habit Apps Column */}
                    <TableCell className="py-3 px-2.5 sm:px-3 text-left align-top sm:align-middle">
                      <div className="flex flex-row items-start gap-2">
                        <span className="flex size-4 sm:size-5 items-center justify-center rounded bg-muted/70 text-muted-foreground shrink-0 mt-0.5">
                          <RiCloseLine className="size-3 sm:size-3.5" aria-hidden />
                        </span>
                        <span className="text-[12px] text-muted-foreground leading-snug">
                          {row.otherText}
                        </span>
                      </div>
                    </TableCell>

                    {/* Kinetic Column (Highlighted Glass Column) */}
                    <TableCell className="py-3 px-2.5 sm:px-3 text-left align-top sm:align-middle bg-foreground/[0.05] dark:bg-foreground/[0.03] border-l border-foreground/15 dark:border-foreground/10">
                      <div className="flex flex-row items-start gap-2">
                        <span className="flex size-4 sm:size-5 items-center justify-center rounded bg-foreground text-background shrink-0 mt-0.5">
                          <RiCheckLine className="size-3 sm:size-3.5 stroke-[2.5]" aria-hidden />
                        </span>
                        <span className="text-[12px] font-semibold text-foreground leading-snug">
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
                      className="w-full text-xs font-display font-medium min-h-[44px] bg-muted text-muted-foreground border-border whitespace-nowrap"
                    >
                      <span>Static Streaks</span>
                    </Button>
                  </TableCell>
                  <TableCell className="py-4 px-2.5 sm:px-4 text-center align-middle bg-foreground/[0.06] dark:bg-foreground/[0.04] border-l border-foreground/15 dark:border-foreground/10">
                    <Button
                      size="sm"
                      variant="default"
                      data-cuelume-press="press"
                      data-cuelume-release="release"
                      data-cuelume-hover="tick"
                      className="w-full text-xs font-display font-semibold bg-foreground text-background hover:bg-foreground/90 min-h-[44px] active:scale-[0.98] group whitespace-nowrap shadow-elevated"
                      onClick={() => onSelectPlan?.("Kinetic")}
                    >
                      <span>Start My 90 Days</span>
                      <RiArrowRightLine className="size-3.5 ml-1 hidden sm:inline transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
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

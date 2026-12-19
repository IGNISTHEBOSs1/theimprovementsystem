import { CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";
import { TIS_SPRINGS } from "@/lib/motion-tokens";

interface DailyClosureCardProps {
  completedToday: number;
  onChooseQuest?: () => void;
}

export function DailyClosureCard({
  completedToday,
}: DailyClosureCardProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.985 }}
      transition={TIS_SPRINGS.settle}
      className="rounded-[20px] milled-slab p-5 sm:p-7 border border-primary/25 bg-primary/[0.03]"
      aria-labelledby="closure-heading"
    >
      <div className="flex items-center gap-2">
        <span className="flex size-7 items-center justify-center rounded-[12px] bg-primary/10 text-kinetic-ink border border-primary/20">
          <CheckCircle2 className="size-4" aria-hidden="true" />
        </span>
        <p className="text-[12px] font-mono font-medium text-kinetic-ink">Session complete</p>
      </div>

      <h2
        id="closure-heading"
        className="mt-3 text-[20px] font-semibold tracking-tight text-foreground"
      >
        You&apos;re done for today.
      </h2>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-[12px] bg-muted border border-border px-3 py-1 text-[12px] font-mono text-foreground font-medium">
          <CheckCircle2 className="size-3.5 text-kinetic-ink" aria-hidden="true" />
          <span className="tabular-nums font-semibold">{completedToday}</span> {completedToday === 1 ? "task" : "tasks"} completed today
        </span>
      </div>

      <p className="mt-2.5 max-w-xl text-body-sm text-muted-foreground">
        Rest and recharge. Your velocity for today is recorded in your trajectory.
      </p>
    </motion.section>
  );
}

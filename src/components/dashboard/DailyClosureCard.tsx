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
      className="py-2"
      aria-labelledby="closure-heading"
    >
      <div className="flex items-center gap-2.5">
        <CheckCircle2 className="size-5 text-kinetic-ink shrink-0" aria-hidden="true" />
        <h2
          id="closure-heading"
          className="text-[20px] font-semibold tracking-tight text-foreground"
        >
          You&apos;re done for today.
        </h2>
      </div>

      <p className="mt-2.5 inline-flex items-center gap-1.5 text-[13px] font-mono text-foreground font-medium">
        <span className="tabular-nums font-semibold">{completedToday}</span> {completedToday === 1 ? "task" : "tasks"} completed today
      </p>

      <p className="mt-2 max-w-xl text-body-sm text-muted-foreground">
        Rest and recharge. Today&apos;s progress is saved.
      </p>
    </motion.section>
  );
}

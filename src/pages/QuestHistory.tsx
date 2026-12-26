import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Check, X, Search, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDashboardDataContext } from "@/providers/DashboardDataProvider";
import { cn } from "@/lib/utils";
import { type Quest, getQuestRole } from "@/types/quest";

function HistoryItem({ quest }: { quest: Quest }) {
  const isCompleted = quest.completed;
  const role = getQuestRole(quest);
  const dateStr = quest.resolvedAt || quest.createdAt;
  const resolvedDate = dateStr
    ? new Date(dateStr).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "";

  return (
    <li className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-muted/25 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5 sm:py-4">
      {/* LEFT: Status icon, task title, and goal connection */}
      <div className="flex min-w-0 items-start gap-3 sm:items-center flex-1">
        <div
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-[12px] mt-0.5 sm:mt-0 border transition-colors",
            isCompleted
              ? "bg-primary/15 text-kinetic-ink border-primary/30"
              : "bg-muted text-muted-foreground border-border"
          )}
          aria-hidden="true"
        >
          {isCompleted ? <Check className="size-4 stroke-[2.5]" /> : <X className="size-4 stroke-[2]" />}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "text-sm sm:text-base font-semibold text-foreground line-clamp-2 break-words leading-snug",
                !isCompleted && "text-muted-foreground font-normal line-through opacity-80"
              )}
            >
              {quest.title}
            </span>

            {/* Commitment Role Badge */}
            <span
              className={cn(
                "inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-medium border shrink-0",
                role === "focus"
                  ? "bg-primary/10 text-primary border-primary/25 font-semibold"
                  : "bg-muted/60 text-muted-foreground border-border/70"
              )}
            >
              {role === "focus" ? "Primary Focus" : "Routine"}
            </span>
          </div>

          {/* Clear Goal Connection with Full Naturally Wrapping Name */}
          {quest.linkedToGoal && quest.goalName && (
            <div className="flex items-start gap-1.5 text-[13px] text-muted-foreground pt-0.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[12px] font-mono font-semibold border border-primary/20 bg-primary/10 text-primary shrink-0 mt-0.5">
                <Target className="size-2.5 shrink-0" aria-hidden="true" />
                <span>Goal</span>
              </span>
              <p className="text-[13px] text-foreground/90 font-medium break-words leading-relaxed">
                {quest.goalName}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* RIGHT: Date & Status Pill */}
      <div className="flex items-center justify-between sm:justify-end gap-3 pl-10 sm:pl-0 shrink-0 text-[13px]">
        <span className="font-mono text-xs text-muted-foreground tabular-nums">{resolvedDate}</span>

        <span
          className={cn(
            "inline-flex items-center rounded-[12px] px-2.5 py-0.5 text-[12px] font-mono font-medium border whitespace-nowrap",
            isCompleted
              ? "bg-primary/10 text-kinetic-ink border-primary/30"
              : "bg-muted text-muted-foreground border-border"
          )}
        >
          {isCompleted ? "Done" : "Missed"}
        </span>
      </div>
    </li>
  );
}

export default function QuestHistory() {
  const { state, loading, error, reload } = useDashboardDataContext();
  const [activeTab, setActiveTab] = useState<"all" | "completed" | "failed">("all");
  const [search, setSearch] = useState("");

  const resolved = useMemo(
    () => state.quests.filter((q) => q.completed || q.failed),
    [state.quests]
  );

  const completedCount = useMemo(
    () => resolved.filter((q) => q.completed).length,
    [resolved]
  );
  const failedCount = useMemo(
    () => resolved.filter((q) => q.failed).length,
    [resolved]
  );
  const completionRate = useMemo(
    () => (resolved.length > 0 ? Math.round((completedCount / resolved.length) * 100) : 0),
    [resolved.length, completedCount]
  );

  const filteredQuests = useMemo(() => {
    return resolved.filter((q) => {
      if (activeTab === "completed" && !q.completed) return false;
      if (activeTab === "failed" && !q.failed) return false;
      if (search.trim()) {
        const query = search.toLowerCase();
        const matchesTitle = q.title.toLowerCase().includes(query);
        const matchesGoal = q.goalName?.toLowerCase().includes(query) ?? false;
        return matchesTitle || matchesGoal;
      }
      return true;
    });
  }, [resolved, activeTab, search]);

  return (
    <div className="max-w-[1120px] mx-auto w-full px-5 sm:px-6 lg:px-8 pt-4 pb-8 sm:py-8">
      <header className="flex items-center gap-2">
        <Link
          to="/profile"
          aria-label="Back to Profile"
          title="Back to Profile"
          className="min-h-[44px] min-w-[44px] -ml-2 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors active:scale-[0.98] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground leading-[1.15] tabular-nums">
          {!loading && !error && completedCount > 0 ? `${completedCount} completed` : "History"}
        </h1>
      </header>

      <div className="mt-8">
        {loading ? (
          <div className="space-y-4" aria-label="Loading task history">
            <div className="h-16 animate-pulse rounded-[20px] bg-muted" />
            <div className="h-16 animate-pulse rounded-[20px] bg-muted" />
            <div className="h-16 animate-pulse rounded-[20px] bg-muted" />
          </div>
        ) : error ? (
          <section
            className="rounded-[20px] border border-border bg-card p-6"
            aria-label="Task history unavailable"
          >
            <p className="text-[13px] font-semibold text-muted-foreground">Your history</p>
            <h2 className="mt-2 text-lg font-semibold text-foreground">
              We couldn't load your task history.
            </h2>
            <p className="mt-2 text-body-md text-muted-foreground">
              This is usually temporary. You can try again now.
            </p>
            <Button size="lg" className="mt-4" onClick={() => void reload()}>
              Try again
            </Button>
          </section>
        ) : resolved.length === 0 ? (
          <section className="rounded-[20px] border border-border bg-card p-6 text-center" aria-label="No task history yet">
            <p className="text-body-md text-muted-foreground">
              Nothing here yet. Completed and unlogged tasks will appear here as you resolve them.
            </p>
          </section>
        ) : (
          <div className="space-y-4">
            {/* Grounded Telemetry Plinth */}
            <div className="milled-slab rounded-[20px] p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="size-14 shrink-0 flex flex-col items-center justify-center rounded-xl bg-primary/10 border border-primary/20 text-primary">
                    <span className="font-mono font-semibold text-lg leading-none tabular-nums">{completionRate}%</span>
                    <span className="text-[12px] font-mono text-muted-foreground font-medium mt-0.5">Rate</span>
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-semibold tracking-tight text-foreground tabular-nums">
                      {completionRate}% All-Time Follow-Through Rate
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5 font-mono tabular-nums">
                      {completedCount} completed / {failedCount} unlogged (buffered) / {resolved.length} total tasks
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={cn(
                      "inline-flex items-center rounded-[12px] px-3 py-1 text-[12px] font-mono font-semibold border whitespace-nowrap",
                      completionRate >= 80
                        ? "border-primary/30 bg-primary/10 text-kinetic-ink"
                        : completionRate >= 60
                        ? "border-border bg-muted text-foreground"
                        : "border-border bg-muted text-muted-foreground"
                    )}
                  >
                    {completionRate >= 80 ? "✓ Strong Momentum" : completionRate >= 60 ? "Steady Rhythm" : "Rebuilding Flow"}
                  </span>
                </div>
              </div>

              {/* Recessed Progress Gauge */}
              <div className="space-y-1.5 pt-1">
                <div className="recessed-track h-2 w-full overflow-hidden rounded-full">
                  <div
                    className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-150 ease-out"
                    style={{ transform: `scaleX(${Math.min(100, Math.max(0, completionRate)) / 100})` }}
                    role="progressbar"
                    aria-valuenow={completionRate}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="All-time follow-through rate"
                  />
                </div>
              </div>
            </div>

            {/* Filter Tabs & Search Bar Header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-1">
              <Tabs
                value={activeTab}
                onValueChange={(val) => setActiveTab(val as "all" | "completed" | "failed")}
                className="w-full sm:w-auto"
              >
                <TabsList className="grid w-full grid-cols-3 sm:w-auto p-1 rounded-[12px] milled-slab">
                  <TabsTrigger
                    value="all"
                    className="text-[13px] font-medium rounded-[12px] text-muted-foreground hover:text-foreground data-[state=active]:bg-background data-[state=active]:text-foreground transition-colors active:scale-[0.98]"
                  >
                    All ({resolved.length})
                  </TabsTrigger>
                  <TabsTrigger
                    value="completed"
                    className="text-[13px] font-medium rounded-[12px] text-muted-foreground hover:text-foreground data-[state=active]:bg-background data-[state=active]:text-foreground transition-colors active:scale-[0.98]"
                  >
                    Completed ({completedCount})
                  </TabsTrigger>
                  <TabsTrigger
                    value="failed"
                    className="text-[13px] font-medium rounded-[12px] text-muted-foreground hover:text-foreground data-[state=active]:bg-background data-[state=active]:text-foreground transition-colors active:scale-[0.98]"
                  >
                    Unlogged ({failedCount})
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              {/* Search input */}
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" aria-hidden="true" />
                <Input
                  name="search"
                  type="search"
                  autoComplete="off"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by title or goal…"
                  className="pl-8 text-[13px] min-h-[44px] bg-card rounded-[12px] border-border"
                  aria-label="Filter tasks"
                />
              </div>
            </div>

            {/* UNIFIED RECEIPT LEDGER CONTAINER */}
            {filteredQuests.length > 0 ? (
              <div className="milled-slab rounded-[20px] overflow-hidden">
                <ul className="divide-y divide-border/50" aria-label="Filtered task history list">
                  {filteredQuests.map((quest) => (
                    <HistoryItem key={quest.id} quest={quest} />
                  ))}
                </ul>
              </div>
            ) : (
              <div className="milled-slab rounded-xl p-8 text-center">
                <p className="text-body-sm text-muted-foreground">
                  No tasks match {search ? `"${search}"` : "this filter"}.
                </p>
                {search && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mt-2 text-[13px] text-primary active:scale-95"
                    onClick={() => setSearch("")}
                  >
                    Clear search
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

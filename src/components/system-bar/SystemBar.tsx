import { useLocation, NavLink } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  LayoutDashboard,
  Compass,
  CheckSquare,
  MessageSquare,
  User,
  Search,
  Settings,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SystemLogo } from "@/components/branding/Logo";
import { triggerHaptic } from "@/lib/haptics";
import { soundEngine } from "@/hooks/useSoundEffects";
import { TIS_SPRINGS } from "@/lib/motion-tokens";
import { Kbd } from "@/components/ui/kbd";

const NAV_ITEMS = [
  {
    to: "/",
    label: "Home",
    icon: LayoutDashboard,
  },
  {
    to: "/journey",
    label: "Pace",
    icon: Compass,
  },
  {
    to: "/quests",
    label: "Tasks",
    icon: CheckSquare,
  },
  {
    to: "/mentor",
    label: "Guide",
    icon: MessageSquare,
  },
  {
    to: "/profile",
    label: "Profile",
    icon: User,
  },
] as const;

// Critically-damped Apple-grade route indicator transition
const INDICATOR_TRANSITION = {
  ...TIS_SPRINGS.settle,
};

interface SystemBarProps {
  username: string;
  activeQuestCount?: number;
  hasTasksAction?: boolean;
  hasMentorInsight?: boolean;
}

export default function SystemBar({
  username,
  activeQuestCount = 0,
  hasTasksAction = false,
  hasMentorInsight = false,
}: SystemBarProps) {
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();
  const indicatorTransition = shouldReduceMotion ? { duration: 0 } : INDICATOR_TRANSITION;

  const isActive = (to: string) =>
    to === "/"
      ? location.pathname === "/"
      : location.pathname.startsWith(to);

  return (
    <>
      {/* ─────────────────────────────────────────────────────────
          Desktop rail
      ───────────────────────────────────────────────────────── */}
      <aside
        className="glass-rail hidden md:flex md:flex-col md:w-64 md:shrink-0 md:h-screen md:sticky md:top-0 z-40"
        aria-label="Primary navigation"
      >
        {/* Identity */}
        <div className="px-6 pt-8 pb-6 border-b border-sidebar-border/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 shadow-xs">
              <SystemLogo size={40} className="w-full h-full" />
            </div>

            <div className="min-w-0">
              <div className="text-list-title font-display font-semibold text-foreground leading-tight truncate">
                {username}
              </div>
              <div className="text-tertiary font-mono font-medium text-muted-foreground mt-0.5">
                Kinetic System
              </div>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav
          className="relative isolate flex flex-col gap-1 px-4 mt-3"
          aria-label="Primary navigation"
        >

          {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
            const active = isActive(to);

            return (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                data-tour={`nav-${label.toLowerCase()}`}
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  if (!active) {
                    soundEngine.playNavigation();
                    triggerHaptic("selection");
                  }
                }}
                className={cn(
                  "relative flex items-center gap-3 pl-4 pr-3 py-2.5 rounded-lg text-list-title transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98] group",
                  active
                    ? "text-foreground font-semibold"
                    : "text-foreground/75 hover:text-foreground hover:bg-accent/40 font-medium",
                )}
              >
                {/* Active indicator bar */}
                {active && (
                  <motion.div
                    layoutId="system-bar-active-indicator"
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-primary"
                    transition={indicatorTransition}
                  />
                )}

                {/* Active background */}
                {active && (
                  <motion.div
                    layoutId="system-bar-active-fill"
                    className="absolute inset-y-0.5 left-2 right-0 rounded-lg system-nav-active"
                    transition={indicatorTransition}
                  />
                )}

                <Icon
                  size={16}
                  strokeWidth={active ? 2 : 1.5}
                  className={cn(
                    "relative shrink-0 transition-colors duration-150",
                    active
                      ? "text-primary"
                      : "text-muted-foreground group-hover:text-foreground",
                  )}
                />

                <span
                  className="relative flex-1 transition-colors duration-150 truncate whitespace-nowrap"
                >
                  {label}
                </span>

                {to === "/quests" && hasTasksAction && (
                  <span
                    className="relative ml-auto size-2 rounded-full bg-primary shrink-0"
                    aria-label="Action needed"
                  />
                )}
                {to === "/quests" && !hasTasksAction && activeQuestCount > 0 && (
                  <span className="relative ml-auto px-1.5 py-0.5 text-[12px] font-mono font-medium text-muted-foreground tabular-nums">
                    {activeQuestCount}
                  </span>
                )}
                {to === "/mentor" && hasMentorInsight && (
                  <span
                    className="relative ml-auto size-2 rounded-full bg-primary shrink-0"
                    aria-label="New note"
                  />
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Footer controls: Settings & Command Palette */}
        <div className="mt-auto px-4 pb-6 space-y-2">
          <NavLink
            to="/profile/settings"
            onClick={() => {
              soundEngine.playNavigation();
              triggerHaptic("selection");
            }}
            className={({ isActive: active }) =>
              cn(
                "w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-btn-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]",
                active
                  ? "bg-accent text-accent-foreground font-semibold"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent/40"
              )
            }
          >
            <Settings className="size-3.5 shrink-0" />
            <span>Settings</span>
          </NavLink>

          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              triggerHaptic("selection");
              window.dispatchEvent(new CustomEvent("kinetic:toggle-command-palette"));
            }}
            className="w-full flex items-center justify-between whitespace-nowrap px-3 py-2 rounded-xl border border-border/70 bg-card/60 hover:bg-accent hover:text-accent-foreground text-btn-sm text-muted-foreground transition-colors group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]"
            title="Open Command Palette (⌘K / Ctrl+K)"
            aria-label="Open command palette"
          >
            <span className="flex items-center gap-2">
              <Search className="size-3.5 text-muted-foreground group-hover:text-foreground transition-colors" />
              <span>Commands…</span>
            </span>
            <Kbd>
              <span className="text-[13px]">⌘</span>K
            </Kbd>
          </button>
        </div>
      </aside>

      {/* ─────────────────────────────────────────────────────────
          Mobile floating capsule dock (Direction A)
      ───────────────────────────────────────────────────────── */}
      <div
        aria-hidden="true"
        className="md:hidden fixed inset-x-0 bottom-0 z-30 pointer-events-none bg-gradient-to-t from-background via-background/75 to-transparent"
        style={{
          height: "calc(84px + env(safe-area-inset-bottom, 0px))",
        }}
      />

      <nav
        className="
          glass-dock
          md:hidden
          fixed
          inset-x-3
          max-w-md
          mx-auto
          z-40
          h-[62px]
          p-1.5
          flex
          items-stretch
          rounded-full
          isolate
          select-none
        "
        style={{
          bottom: "calc(10px + env(safe-area-inset-bottom, 0px))",
        }}
        aria-label="Primary navigation, mobile"
      >
        {NAV_ITEMS.map(
          ({ to, label, icon: Icon }) => {
            const active = isActive(to);

            return (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                data-tour={`nav-${label.toLowerCase()}`}
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  if (!active) soundEngine.playNavigation();
                  triggerHaptic("selection");
                }}
                className="
                  relative
                  flex-1
                  flex
                  items-center
                  justify-center
                  min-w-[44px]
                  h-full
                  rounded-full
                  touch-manipulation
                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-ring
                  active:scale-[0.95]
                  transition-transform
                  duration-150
                  group
                "
              >
                {/* 1. Concentric sliding active pill indicator matching capsule curvature */}
                {active && (
                  <motion.div
                    layoutId="system-bar-active-indicator-mobile"
                    className="
                      absolute
                      inset-0
                      rounded-full
                      glass-nav-pill
                      pointer-events-none
                      z-0
                    "
                    transition={indicatorTransition}
                  />
                )}

                {/* 2. Uniform stroke icon with duotone active wash + balanced typography */}
                <div
                  className="relative z-10 flex flex-col items-center justify-center gap-1 max-w-full px-1 pointer-events-none"
                >
                  <div className="relative flex items-center justify-center">
                    <Icon
                      size={20}
                      strokeWidth={active ? 2.1 : 1.65}
                      fill={active ? "currentColor" : "none"}
                      fillOpacity={active ? 0.14 : 0}
                      className={cn(
                        "size-5 transition-[transform,color] duration-150",
                        active
                          ? "text-kinetic-ink -translate-y-[0.5px]"
                          : "text-muted-foreground/85 group-hover:text-foreground",
                      )}
                    />

                    {/* Subtle dot shown ONLY for unseen action/note signals */}
                    {to === "/quests" && hasTasksAction && (
                      <span
                        className="absolute -top-0.5 -right-1.5 size-1.5 rounded-full bg-kinetic ring-1 ring-card pointer-events-none"
                        aria-hidden="true"
                      />
                    )}

                    {to === "/mentor" && hasMentorInsight && (
                      <span
                        className="absolute -top-0.5 -right-1.5 size-1.5 rounded-full bg-kinetic ring-1 ring-card pointer-events-none"
                        aria-hidden="true"
                      />
                    )}
                  </div>

                  <span
                    className={cn(
                      "text-floor leading-none whitespace-nowrap max-w-full truncate transition-colors duration-150",
                      active
                        ? "text-foreground font-semibold"
                        : "text-muted-foreground font-medium group-hover:text-foreground",
                    )}
                  >
                    {label}
                  </span>
                </div>
              </NavLink>
            );
          },
        )}
      </nav>
    </>
  );
}
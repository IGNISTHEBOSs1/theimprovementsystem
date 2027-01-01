/**
 * ThemeProvider.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Applies the canonical dark-only Monarch theme (Woodsmoke + Neon Emerald)
 * by writing CSS custom properties to :root and locking data-theme and
 * color-scheme="dark" on <html>.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import {
  createContext,
  useContext,
  useEffect,
  type ReactNode,
} from "react";

import {
  WOODSMOKE,
  buildThemeCssVars,
} from "@/tokens/colors";

export type ThemeName = "Monarch";

export interface ThemeConfig {
  name: ThemeName;
  description: string;
  swatch: string;
  vars: Record<string, string>;
}

// ── Canonical Theme: Woodsmoke + Neon Emerald (90% / 10%) ──
export const THEMES: Record<ThemeName, ThemeConfig> = {
  Monarch: {
    name: "Monarch",
    description: "Woodsmoke dark canvas with Neon Emerald accent",
    swatch: WOODSMOKE["950"],
    vars: buildThemeCssVars(),
  },
};

export const THEME_NAMES: ThemeName[] = ["Monarch"];

interface ThemeContextValue {
  theme: ThemeName;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useThemeContext(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useThemeContext must be used inside ThemeProvider");
  return ctx;
}

export function applyTheme(theme: ThemeName = "Monarch") {
  const vars = THEMES[theme].vars;
  const root = document.documentElement;

  for (const [prop, value] of Object.entries(vars)) {
    root.style.setProperty(prop, value);
  }

  root.setAttribute("data-theme", theme.toLowerCase());
  root.style.colorScheme = "dark";
  root.classList.add("dark");

  const themeMetas = document.querySelectorAll('meta[name="theme-color"]');
  themeMetas.forEach((meta) => meta.setAttribute("content", WOODSMOKE["950"]));
}

interface ThemeProviderProps {
  children: ReactNode;
  defaultTheme?: ThemeName;
}

export function ThemeProvider({
  children,
  defaultTheme = "Monarch",
}: ThemeProviderProps) {
  useEffect(() => {
    applyTheme(defaultTheme);
  }, [defaultTheme]);

  return (
    <ThemeContext.Provider value={{ theme: defaultTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

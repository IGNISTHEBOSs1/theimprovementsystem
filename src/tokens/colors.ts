/**
 * Canonical Color Palette & Design Token Single Source of Truth.
 *
 * Every color used across CSS variables, Tailwind utilities, React components,
 * HTML Canvas, and inline SVG MUST originate from this file so the entire app's
 * palette can be inspected, tested, and updated from one location.
 *
 * Brand System:
 * - Primary Surface Family (90%): Woodsmoke (#0e0f10 dark ground, #181a1b cards)
 * - Accent Color (10%): Neon Emerald (#34D399 dark / #047857 light)
 */

export const WOODSMOKE = {
  "50": "#fafbfc",
  "100": "#f4f5f5",
  "200": "#e5e6e7",
  "300": "#d5d6d7",
  "400": "#a3a3a3",
  "500": "#737373",
  "600": "#54575a",
  "700": "#262626",
  "800": "#1f1f1f",
  "900": "#161616",
  "950": "#0a0a0a",
} as const;

export const SURFACE_DARK_NAV = "#121212" as const;
export const TEXT_DARK_MAIN = "#f5f5f5" as const;

export const ACCENT = {
  /** Canonical Neon Emerald accent (#34D399 dark primary, progress bars, dots). */
  DEFAULT: "#34D399",
  /** Rich emerald hover stop for filled dark controls (7.56:1 with #0e0f10 ink). */
  hover: "#10B981",
  /** Accessible deep emerald for light-mode primary fills & text on Woodsmoke-50/white cards (>= 4.5:1). */
  inkLight: "#047857",
  inkLightHover: "#065F46",
  /** Accessible emerald fill for light-mode dots, progress bars, and non-text UI graphics (>= 3:1). */
  fillLight: "#059669",
  /** Pure white surface stop used only for light-mode elevated cards. */
  surfaceWhite: "#ffffff",
} as const;

export const DANGER = {
  /** Accessible crimson danger indicator for dark surfaces (7.16:1 on #0a0a0a, 6.54:1 on #161616). */
  dark: "#F87171",
  /** Accessible crimson danger indicator for light surfaces (6.24:1 on #fafbfc, 6.47:1 on #ffffff). */
  light: "#B91C1C",
} as const;

/** Form-field border stops meeting WCAG 1.4.11 (>= 3:1): light 3.44:1 on #fafbfc, 3.56:1 on #fff; dark 3.59:1 on #0e0f10, 3.26:1 on #181a1b. */
export const FIELD_BORDER = { light: "#85888c", dark: "#686b70" } as const;

export const COLOR_PALETTE = {
  woodsmoke: WOODSMOKE,
  accent: ACCENT,
} as const;

/** Converts #RRGGBB hex to space-separated HSL channels ("H S% L%") for Tailwind/shadcn vars. */
export function hexToHslChannels(hex: string): string {
  const clean = hex.replace("#", "").trim();
  const full = clean.length === 3
    ? clean.split("").map((c) => c + c).join("")
    : clean;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

/** Converts #RRGGBB hex + alpha [0..1] to an rgba(...) string for Canvas & inline styles. */
export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  const full = clean.length === 3
    ? clean.split("").map((c) => c + c).join("")
    : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Relative luminance (0..1) and WCAG contrast helper for programmatic tests & checks. */
export function getRelativeLuminance(hex: string): number {
  const clean = hex.replace("#", "").trim();
  const full = clean.length === 3
    ? clean.split("").map((c) => c + c).join("")
    : clean;
  const channels = [0, 2, 4].map((offset) => {
    const c = parseInt(full.slice(offset, offset + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Semantic role hex assignments (90% Woodsmoke surfaces + 10% Neon Emerald accent).
 */
export const SEMANTIC_HEX = {
  dark: {
    background: WOODSMOKE["950"],         // #0a0a0a
    foreground: TEXT_DARK_MAIN,           // #f5f5f5
    card: WOODSMOKE["900"],               // #161616
    cardElevated: WOODSMOKE["800"],       // #1f1f1f
    popover: WOODSMOKE["900"],            // #161616
    popoverForeground: TEXT_DARK_MAIN,    // #f5f5f5
    primary: ACCENT.DEFAULT,              // #34D399
    primaryForeground: WOODSMOKE["950"],  // #0a0a0a (10.27:1 on #34D399)
    primaryHover: ACCENT.hover,
    secondary: WOODSMOKE["800"],          // #1f1f1f
    secondaryForeground: TEXT_DARK_MAIN,
    accent: WOODSMOKE["800"],             // #1f1f1f
    accentForeground: TEXT_DARK_MAIN,
    muted: WOODSMOKE["800"],              // #1f1f1f
    mutedForeground: WOODSMOKE["400"],    // #a3a3a3 (7.18:1 on #161616, 8.02:1 on #0a0a0a)
    border: WOODSMOKE["700"],             // #262626
    input: FIELD_BORDER.dark,             // #686b70
    ring: ACCENT.DEFAULT,                 // #34D399
    destructive: DANGER.dark,             // #F87171 (7.16:1 on #0a0a0a, 6.54:1 on #161616)
    destructiveForeground: WOODSMOKE["950"],
    success: ACCENT.DEFAULT,              // #34D399
    successForeground: WOODSMOKE["950"],
    warning: WOODSMOKE["400"],            // Neutral stop
    warningForeground: WOODSMOKE["950"],
    accentFill: ACCENT.DEFAULT,           // #34D399
    accentInk: ACCENT.DEFAULT,            // #34D399
    sidebarBackground: SURFACE_DARK_NAV,  // #121212
    sidebarForeground: WOODSMOKE["200"],
    sidebarAccent: WOODSMOKE["800"],
    sidebarAccentForeground: TEXT_DARK_MAIN,
    sidebarBorder: WOODSMOKE["700"],      // #262626
  },
  light: {
    background: WOODSMOKE["50"],          // #fafbfc
    foreground: WOODSMOKE["950"],         // #0e0f10
    card: ACCENT.surfaceWhite,            // #ffffff
    cardElevated: ACCENT.surfaceWhite,    // #ffffff
    popover: ACCENT.surfaceWhite,         // #ffffff
    popoverForeground: WOODSMOKE["950"],
    primary: ACCENT.inkLight,             // #047857 (5.29:1 on #fafbfc with #fafbfc text)
    primaryForeground: WOODSMOKE["50"],   // #fafbfc
    primaryHover: ACCENT.inkLightHover,
    secondary: WOODSMOKE["100"],          // #f4f5f5
    secondaryForeground: WOODSMOKE["950"],
    accent: WOODSMOKE["100"],             // #f4f5f5
    accentForeground: WOODSMOKE["950"],
    muted: WOODSMOKE["100"],              // #f4f5f5
    mutedForeground: WOODSMOKE["600"],    // #54575a (7.02:1 on #fafbfc, 7.27:1 on #ffffff)
    border: WOODSMOKE["200"],             // #e5e6e7
    input: FIELD_BORDER.light,            // #85888c (3.44:1 on #fafbfc, 3.56:1 on #ffffff)
    ring: ACCENT.inkLight,
    destructive: DANGER.light,            // #B91C1C (6.24:1 on #fafbfc, 6.47:1 on #ffffff)
    destructiveForeground: WOODSMOKE["50"],
    success: ACCENT.inkLight,
    successForeground: WOODSMOKE["50"],
    warning: WOODSMOKE["600"],
    warningForeground: WOODSMOKE["50"],
    accentFill: ACCENT.fillLight,         // #059669 (for filled dots/bars, 3.64:1 / 3.77:1)
    accentInk: ACCENT.inkLight,           // #047857 (for light-bg text/links, 5.29:1 / 5.48:1)
    sidebarBackground: WOODSMOKE["100"],
    sidebarForeground: WOODSMOKE["900"],
    sidebarAccent: WOODSMOKE["200"],
    sidebarAccentForeground: WOODSMOKE["950"],
    sidebarBorder: WOODSMOKE["200"],
  },
} as const;

export function buildThemeCssVars(mode: "light" | "dark"): Record<string, string> {
  const s = SEMANTIC_HEX[mode];
  return {
    "--background": hexToHslChannels(s.background),
    "--foreground": hexToHslChannels(s.foreground),
    "--card": hexToHslChannels(s.card),
    "--card-foreground": hexToHslChannels(s.foreground),
    "--card-elevated": hexToHslChannels(s.cardElevated),
    "--popover": hexToHslChannels(s.popover),
    "--popover-foreground": hexToHslChannels(s.popoverForeground),
    "--primary": hexToHslChannels(s.primary),
    "--primary-foreground": hexToHslChannels(s.primaryForeground),
    "--primary-glow": hexToHslChannels(s.accentFill),
    "--secondary": hexToHslChannels(s.secondary),
    "--secondary-foreground": hexToHslChannels(s.secondaryForeground),
    "--secondary-glow": hexToHslChannels(s.border),
    "--accent": hexToHslChannels(s.accent),
    "--accent-foreground": hexToHslChannels(s.accentForeground),
    "--accent-glow": hexToHslChannels(s.border),
    "--muted": hexToHslChannels(s.muted),
    "--muted-foreground": hexToHslChannels(s.mutedForeground),
    "--border": hexToHslChannels(s.border),
    "--input": hexToHslChannels(s.input),
    "--ring": hexToHslChannels(s.ring),
    "--glass": hexToHslChannels(s.card),
    "--glass-border": hexToHslChannels(s.border),
    "--destructive": hexToHslChannels(s.destructive),
    "--destructive-foreground": hexToHslChannels(s.destructiveForeground),
    "--success": hexToHslChannels(s.success),
    "--success-foreground": hexToHslChannels(s.successForeground),
    "--warning": hexToHslChannels(s.warning),
    "--warning-foreground": hexToHslChannels(s.warningForeground),
    "--kinetic-emerald": hexToHslChannels(s.accentFill),
    "--kinetic-emerald-ink": hexToHslChannels(s.accentInk),
    "--kinetic-cobalt": hexToHslChannels(s.primary),
    "--kinetic-cobalt-hover": hexToHslChannels(s.primaryHover),
    "--kinetic-cobalt-ink": hexToHslChannels(s.accentInk),
    "--sidebar-background": hexToHslChannels(s.sidebarBackground),
    "--sidebar-foreground": hexToHslChannels(s.sidebarForeground),
    "--sidebar-primary": hexToHslChannels(s.primary),
    "--sidebar-primary-foreground": hexToHslChannels(s.primaryForeground),
    "--sidebar-accent": hexToHslChannels(s.sidebarAccent),
    "--sidebar-accent-foreground": hexToHslChannels(s.sidebarAccentForeground),
    "--sidebar-border": hexToHslChannels(s.sidebarBorder),
    "--sidebar-ring": hexToHslChannels(s.ring),
    // Direct CSS variables for rgba / linear-gradient rules in index.css (auto-synced with tokens)
    "--kinetic-accent-hex": s.accentFill,
    "--kinetic-accent-rgb": mode === "dark" ? "52, 211, 153" : "5, 150, 105",
    "--woodsmoke-950": WOODSMOKE["950"],
    "--woodsmoke-900": WOODSMOKE["900"],
    "--woodsmoke-800": WOODSMOKE["800"],
    "--woodsmoke-700": WOODSMOKE["700"],
    "--woodsmoke-50": WOODSMOKE["50"],
  };
}

/** Pre-computed SVG/Canvas palette helpers derived directly from WOODSMOKE + ACCENT. */
export const CANVAS_PALETTE = {
  dark: {
    sphereStops: [WOODSMOKE["800"], WOODSMOKE["900"], WOODSMOKE["950"]] as const,
    ringStroke: hexToRgba(WOODSMOKE["50"], 0.14),
    graticuleStroke: hexToRgba(WOODSMOKE["50"], 0.06),
    landFill: hexToRgba(WOODSMOKE["50"], 0.08),
    landStroke: hexToRgba(WOODSMOKE["50"], 0.42),
    rimStroke: hexToRgba(WOODSMOKE["50"], 0.22),
    atmosphereInner: hexToRgba(ACCENT.DEFAULT, 0.04),
    atmosphereOuter: hexToRgba(ACCENT.DEFAULT, 0.10),
    specularStart: hexToRgba(WOODSMOKE["50"], 0.10),
    beaconRgb: "52, 211, 153",
    beaconStroke: WOODSMOKE["50"],
  },
  light: {
    sphereStops: [WOODSMOKE["50"], WOODSMOKE["100"], WOODSMOKE["200"]] as const,
    ringStroke: hexToRgba(WOODSMOKE["950"], 0.14),
    graticuleStroke: hexToRgba(WOODSMOKE["950"], 0.06),
    landFill: hexToRgba(WOODSMOKE["950"], 0.08),
    landStroke: hexToRgba(WOODSMOKE["950"], 0.42),
    rimStroke: hexToRgba(WOODSMOKE["950"], 0.22),
    atmosphereInner: hexToRgba(WOODSMOKE["950"], 0.02),
    atmosphereOuter: hexToRgba(ACCENT.fillLight, 0.08),
    specularStart: hexToRgba(WOODSMOKE["50"], 0.60),
    beaconRgb: "5, 150, 105",
    beaconStroke: WOODSMOKE["50"],
  },
} as const;

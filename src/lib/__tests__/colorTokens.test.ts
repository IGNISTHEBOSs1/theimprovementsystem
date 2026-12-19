import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  COLOR_PALETTE,
  WOODSMOKE,
  FIELD_BORDER,
  ACCENT,
  SEMANTIC_HEX,
  buildThemeCssVars,
  getContrastRatio,
  hexToHslChannels,
  hexToRgba,
} from "../../tokens/colors.ts";

function parseCssBlockVars(cssText: string, selectorRegex: RegExp): Record<string, string> {
  const match = cssText.match(selectorRegex);
  assert.ok(match && match[1], `Missing CSS block matching ${selectorRegex}`);
  const vars: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^\s*(--[a-z0-9-]+)\s*:\s*([^;]+);/);
    if (kv) {
      vars[kv[1]] = kv[2].trim();
    }
  }
  return vars;
}

describe("Phase C Design Tokens (Woodsmoke + Neon Emerald #34D399 / #047857)", () => {
  it("defines exact Woodsmoke 50-950 stops and Neon Emerald #34D399", () => {
    assert.deepEqual(COLOR_PALETTE.woodsmoke, {
      "50": "#fafbfc",
      "100": "#f4f5f5",
      "200": "#e5e6e7",
      "300": "#d5d6d7",
      "400": "#a3a5a8",
      "500": "#737679",
      "600": "#54575a",
      "700": "#404245",
      "800": "#282929",
      "900": "#181a1b",
      "950": "#0e0f10",
    });
    assert.equal(ACCENT.DEFAULT, "#34D399");
    assert.equal(ACCENT.inkLight, "#047857");
    assert.equal(WOODSMOKE["950"], "#0e0f10");
  });

  it("enforces WCAG AA >= 4.5:1 contrast across dark (90% #0e0f10 / 10% #34D399) and light tokens", () => {
    const dark = SEMANTIC_HEX.dark;
    assert.equal(dark.background, WOODSMOKE["950"]);
    assert.equal(dark.card, WOODSMOKE["900"]);
    assert.equal(dark.primary, ACCENT.DEFAULT);
    assert.equal(dark.primaryForeground, WOODSMOKE["950"]);

    assert.ok(getContrastRatio(dark.foreground, dark.background) >= 15);
    assert.ok(getContrastRatio(dark.mutedForeground, dark.background) >= 4.5);
    assert.ok(getContrastRatio(dark.mutedForeground, dark.card) >= 4.5);
    assert.ok(getContrastRatio(dark.primary, dark.background) >= 4.5);
    assert.ok(getContrastRatio(dark.primary, dark.card) >= 4.5);
    assert.ok(getContrastRatio(dark.primaryForeground, dark.primary) >= 4.5);
    assert.ok(getContrastRatio(dark.primaryForeground, ACCENT.hover) >= 4.5);

    const light = SEMANTIC_HEX.light;
    assert.ok(getContrastRatio(light.foreground, light.background) >= 15);
    assert.ok(getContrastRatio(light.mutedForeground, light.background) >= 4.5);
    assert.ok(getContrastRatio(light.mutedForeground, light.card) >= 4.5);
    assert.ok(getContrastRatio(light.primary, light.background) >= 4.5);
    assert.ok(getContrastRatio(light.primaryForeground, light.primary) >= 4.5);
    assert.ok(getContrastRatio(light.primaryForeground, ACCENT.inkLightHover) >= 4.5);
    assert.ok(getContrastRatio(light.accentFill, light.background) >= 3);
    assert.ok(getContrastRatio(light.accentFill, light.card) >= 3);
  });

  it("keeps src/index.css :root and .dark variables synced with buildThemeCssVars()", () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");
    const rootVars = parseCssBlockVars(css, /:root\s*\{([\s\S]*?)\r?\n\s*\}/);
    const darkVars = parseCssBlockVars(css, /\.dark\s*\{([\s\S]*?)\r?\n\s*\}/);

    for (const [mode, parsedVars] of [
      ["light", rootVars],
      ["dark", darkVars],
    ] as const) {
      const expected = buildThemeCssVars(mode);
      for (const key of [
        "--background",
        "--foreground",
        "--card",
        "--card-elevated",
        "--primary",
        "--primary-foreground",
        "--muted",
        "--muted-foreground",
        "--border",
        "--ring",
        "--sidebar-primary",
        "--sidebar-ring",
        "--kinetic-accent-hex",
        "--kinetic-accent-rgb",
      ]) {
        assert.equal(
          parsedVars[key],
          expected[key],
          `${mode} CSS variable ${key} in src/index.css must match src/tokens/colors.ts`,
        );
      }
    }

    assert.equal(hexToHslChannels("#34D399"), "158 64% 52%");
    assert.equal(hexToRgba("#34D399", 0.5), "rgba(52, 211, 153, 0.5)");
  });

  it("removes Orbitron and Instrument Serif fonts everywhere and enforces strict font scale", () => {
    const srcDir = path.resolve(process.cwd(), "src");
    const mainTsx = fs.readFileSync(path.resolve(srcDir, "main.tsx"), "utf8");
    assert.equal(mainTsx.includes("@fontsource/orbitron"), false);
    assert.equal(mainTsx.includes("@fontsource/instrument-serif"), false);

    const fontViolations: string[] = [];
    const scanFonts = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === "__tests__" || entry.name === "tokens" || entry.name === "assets") continue;
          scanFonts(full);
        } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx") || entry.name.endsWith(".css")) {
          const content = fs.readFileSync(full, "utf8");
          if (/\bfont-serif\b|Orbitron|Instrument Serif/i.test(content)) {
            fontViolations.push(path.relative(srcDir, full));
          }
        }
      }
    };
    scanFonts(srcDir);
    assert.deepEqual(fontViolations, []);
  });

  it("leaves no stray hardcoded hexes, rgba literals, or non-token Tailwind classes in src/", () => {
    const srcDir = path.resolve(process.cwd(), "src");
    const classViolations: string[] = [];
    const hexViolations: string[] = [];

    // Official Google 4-color G vector brand mark in Auth.tsx (brand guideline exception)
    const googleBrandHexes = new Set(["#4285F4", "#34A853", "#FBBC05", "#EA4335"]);

    const scan = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === "__tests__" || entry.name === "tokens" || entry.name === "assets") continue;
          scan(full);
        } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
          const content = fs.readFileSync(full, "utf8");
          if (
            /(?<!-)\b(?:emerald|blue|sky|amber|red|rose|zinc|slate|gray|stone|neutral|violet|purple|indigo)-\d{2,3}\b/.test(
              content,
            ) ||
            /\btext-sky-\d{2,3}\b|\bbg-cobalt(?:-hover)?\b|\btext-cobalt(?:-ink)?\b/.test(content)
          ) {
            classViolations.push(path.relative(srcDir, full));
          }
          const hexMatches = content.match(/#[0-9A-Fa-f]{3,8}\b/g) ?? [];
          const stray = hexMatches.filter((h) => !googleBrandHexes.has(h.toUpperCase()));
          if (stray.length > 0) {
            hexViolations.push(`${path.relative(srcDir, full)}: ${stray.join(", ")}`);
          }
        }
      }
    };

    scan(srcDir);
    assert.deepEqual(classViolations, []);
    assert.deepEqual(hexViolations, []);

    const indexCss = fs.readFileSync(path.resolve(srcDir, "index.css"), "utf8");
    assert.equal(
      /rgba\(\s*\d/.test(indexCss),
      false,
      "src/index.css must use CSS variables/hsl tokens instead of raw rgba(num, ...) literals",
    );
  });

  it("keeps PWA manifest and Android widget resources synced with Woodsmoke + Neon Emerald", () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "public/site.webmanifest"), "utf8"),
    ) as { theme_color: string; background_color: string };
    assert.equal(manifest.theme_color.toLowerCase(), WOODSMOKE["950"]);
    assert.equal(manifest.background_color.toLowerCase(), WOODSMOKE["950"]);

    const nightColors = fs.readFileSync(
      path.resolve(process.cwd(), "android/app/src/main/res/values-night/colors.xml"),
      "utf8",
    );
    assert.match(nightColors, /#0E0F10/i);
    assert.match(nightColors, /#181A1B/i);
    assert.match(nightColors, /#34D399/i);
  });

  it("enforces >= 3:1 form-field border contrast and light-mode layered elevation (dark flat)", () => {
    assert.equal(SEMANTIC_HEX.light.input, FIELD_BORDER.light);
    assert.equal(SEMANTIC_HEX.dark.input, FIELD_BORDER.dark);

    for (const mode of ["light", "dark"] as const) {
      const s = SEMANTIC_HEX[mode];
      assert.ok(getContrastRatio(s.input, s.background) >= 3, `${mode} input vs background must be >= 3:1`);
      assert.ok(getContrastRatio(s.input, s.card) >= 3, `${mode} input vs card must be >= 3:1`);
    }

    const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");
    const rootVars = parseCssBlockVars(css, /:root\s*\{([\s\S]*?)\r?\n\s*\}/);
    const darkVars = parseCssBlockVars(css, /\.dark\s*\{([\s\S]*?)\r?\n\s*\}/);

    assert.equal(rootVars["--input"], buildThemeCssVars("light")["--input"]);
    assert.equal(darkVars["--input"], buildThemeCssVars("dark")["--input"]);

    const splitTopLevelCommas = (val: string): string[] => {
      const parts: string[] = [];
      let depth = 0;
      let start = 0;
      for (let i = 0; i < val.length; i++) {
        if (val[i] === "(") depth++;
        else if (val[i] === ")") depth = Math.max(0, depth - 1);
        else if (val[i] === "," && depth === 0) {
          parts.push(val.slice(start, i).trim());
          start = i + 1;
        }
      }
      parts.push(val.slice(start).trim());
      return parts.filter(Boolean);
    };

    assert.equal(splitTopLevelCommas(rootVars["--shadow-card"]).length, 3);
    assert.equal(splitTopLevelCommas(rootVars["--shadow-elevated"]).length, 3);
    assert.equal(darkVars["--shadow-card"], "none");
    assert.equal(darkVars["--shadow-elevated"], "none");
  });
});

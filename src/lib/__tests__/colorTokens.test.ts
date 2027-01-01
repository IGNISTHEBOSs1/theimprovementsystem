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

describe("Dark-Only Design Tokens (Woodsmoke + Neon Emerald #34D399)", () => {
  it("defines exact Woodsmoke 50-950 stops and Neon Emerald #34D399", () => {
    assert.deepEqual(COLOR_PALETTE.woodsmoke, {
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
    });
    assert.equal(ACCENT.DEFAULT, "#34D399");
    assert.equal(WOODSMOKE["950"], "#0a0a0a");
  });

  it("enforces WCAG AA >= 4.5:1 contrast across dark-only tokens (90% #0a0a0a / 10% #34D399)", () => {
    assert.equal(SEMANTIC_HEX.background, WOODSMOKE["950"]);
    assert.equal(SEMANTIC_HEX.card, WOODSMOKE["900"]);
    assert.equal(SEMANTIC_HEX.primary, ACCENT.DEFAULT);
    assert.equal(SEMANTIC_HEX.primaryForeground, WOODSMOKE["950"]);

    assert.ok(getContrastRatio(SEMANTIC_HEX.foreground, SEMANTIC_HEX.background) >= 15);
    assert.ok(getContrastRatio(SEMANTIC_HEX.mutedForeground, SEMANTIC_HEX.background) >= 4.5);
    assert.ok(getContrastRatio(SEMANTIC_HEX.mutedForeground, SEMANTIC_HEX.card) >= 4.5);
    assert.ok(getContrastRatio(SEMANTIC_HEX.primary, SEMANTIC_HEX.background) >= 4.5);
    assert.ok(getContrastRatio(SEMANTIC_HEX.primary, SEMANTIC_HEX.card) >= 4.5);
    assert.ok(getContrastRatio(SEMANTIC_HEX.primaryForeground, SEMANTIC_HEX.primary) >= 4.5);
    assert.ok(getContrastRatio(SEMANTIC_HEX.primaryForeground, ACCENT.hover) >= 4.5);
  });

  it("keeps src/index.css :root dark-only variables synced with buildThemeCssVars()", () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");
    const rootVars = parseCssBlockVars(css, /:root\s*\{([\s\S]*?)\r?\n\s*\}/);
    assert.equal(/\.dark\b|:root:not\(\.dark\)/.test(css), false, "src/index.css must have zero .dark or :root:not(.dark) rules");

    const expected = buildThemeCssVars();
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
        rootVars[key],
        expected[key],
        `CSS variable ${key} in src/index.css must match src/tokens/colors.ts`,
      );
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

  it("leaves no stray hardcoded hexes, rgba literals, dark: variants, or non-token Tailwind classes in src/", () => {
    const srcDir = path.resolve(process.cwd(), "src");
    const classViolations: string[] = [];
    const hexViolations: string[] = [];
    const darkVariantViolations: string[] = [];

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
          if (/\bdark:/.test(content)) {
            darkVariantViolations.push(path.relative(srcDir, full));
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
    assert.deepEqual(darkVariantViolations, []);
    assert.deepEqual(hexViolations, []);

    const indexCss = fs.readFileSync(path.resolve(srcDir, "index.css"), "utf8");
    assert.equal(
      /rgba\(\s*\d/.test(indexCss),
      false,
      "src/index.css must use CSS variables/hsl tokens instead of raw rgba(num, ...) literals",
    );
  });

  it("keeps PWA manifest and Android widget resources dark-only with Woodsmoke + Neon Emerald", () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "public/site.webmanifest"), "utf8"),
    ) as { theme_color: string; background_color: string };
    assert.equal(manifest.theme_color.toLowerCase(), WOODSMOKE["950"]);
    assert.equal(manifest.background_color.toLowerCase(), WOODSMOKE["950"]);

    const colorsXml = fs.readFileSync(
      path.resolve(process.cwd(), "android/app/src/main/res/values/colors.xml"),
      "utf8",
    );
    assert.match(colorsXml, /#0A0A0A/i);
    assert.match(colorsXml, /#161616/i);
    assert.match(colorsXml, /#34D399/i);

    assert.equal(
      fs.existsSync(path.resolve(process.cwd(), "android/app/src/main/res/values-night/colors.xml")),
      false,
      "Redundant values-night/colors.xml must not exist in dark-only app",
    );

    const stylesXml = fs.readFileSync(
      path.resolve(process.cwd(), "android/app/src/main/res/values/styles.xml"),
      "utf8",
    );
    assert.equal(/AppCompat\.Light|DayNight/i.test(stylesXml), false);
    assert.match(stylesXml, /windowLightStatusBar">false</);

    const coneJava = fs.readFileSync(
      path.resolve(process.cwd(), "android/app/src/main/java/com/kinetic/app/widgets/WidgetConeRenderer.java"),
      "utf8",
    );
    assert.equal(/isDarkMode|#FFFFFF|#059669|fafafa/i.test(coneJava), false);

    const widgetStorageJava = fs.readFileSync(
      path.resolve(process.cwd(), "android/app/src/main/java/com/kinetic/app/widgets/WidgetStorage.java"),
      "utf8",
    );
    assert.equal(/isDarkMode|UI_MODE_NIGHT/i.test(widgetStorageJava), false);
  });

  it("enforces >= 3:1 form-field border contrast and flat dark card surfaces", () => {
    assert.equal(SEMANTIC_HEX.input, FIELD_BORDER.DEFAULT);
    assert.ok(getContrastRatio(SEMANTIC_HEX.input, SEMANTIC_HEX.background) >= 3);
    assert.ok(getContrastRatio(SEMANTIC_HEX.input, SEMANTIC_HEX.card) >= 3);

    const css = fs.readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");
    const rootVars = parseCssBlockVars(css, /:root\s*\{([\s\S]*?)\r?\n\s*\}/);

    assert.equal(rootVars["--input"], buildThemeCssVars()["--input"]);
    assert.equal(rootVars["--shadow-card"], "none");
    assert.equal(rootVars["--shadow-elevated"], "none");
  });
});

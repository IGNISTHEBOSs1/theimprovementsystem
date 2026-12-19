# Kinetic Color Tokens

Single source of truth: [`src/tokens/colors.ts`](src/tokens/colors.ts).

All CSS variables (`src/index.css`), Tailwind utilities (`tailwind.config.ts`), `ThemeProvider`, Canvas graphics, SVGs, and Android widget resources derive from [`src/tokens/colors.ts`](src/tokens/colors.ts). Hardcoded hex/rgba literals and arbitrary Tailwind palette classes are prohibited outside `src/tokens/`.

---

## 1. Palette (90% Woodsmoke / 10% Neon Emerald)

### Woodsmoke Surface Scale (`WOODSMOKE`)

| Token | Hex | Usage |
| --- | --- | --- |
| `woodsmoke-50` | `#fafbfc` | Light-mode canvas (`background`), light primary button text (`primaryForeground`), dark-mode primary text (`foreground`) |
| `woodsmoke-100` | `#f4f5f5` | Light-mode `secondary`, `accent`, `muted`, `sidebarBackground` |
| `woodsmoke-200` | `#e5e6e7` | Light-mode `border`, `sidebarBorder`, dark `sidebarForeground` |
| `woodsmoke-300` | `#d5d6d7` | Dark-mode neutral `destructive` high-contrast stop |
| `woodsmoke-400` | `#a3a5a8` | Dark-mode `mutedForeground` and neutral `warning` |
| `woodsmoke-500` | `#737679` | Neutral mid-tone stop |
| `woodsmoke-600` | `#54575a` | Light-mode `mutedForeground` and neutral `warning` |
| `woodsmoke-700` | `#404245` | Dark-mode hairline `border`, light-mode neutral `destructive` |
| `woodsmoke-800` | `#282929` | Dark-mode `cardElevated`, `secondary`, `accent`, `muted`, `sidebarBorder` |
| `woodsmoke-900` | `#181a1b` | Dark-mode `card`, `popover`, `sidebarAccent` |
| `woodsmoke-950` | `#0e0f10` | **Primary Dark Canvas** (`background` dark), dark `primaryForeground` on `#34D399`, light-mode `foreground` |

### Neon Emerald Accent (`ACCENT`)

| Token | Hex | Usage |
| --- | --- | --- |
| `accent.DEFAULT` | `#34D399` | Dark-mode primary CTA fill, active dots, progress fills, focus rings, beacon markers |
| `accent.hover` | `#10B981` | Dark-mode hover stop for filled `#34D399` controls (`7.56:1` with `#0e0f10`) |
| `accent.inkLight` | `#047857` | Light-mode primary CTA fill, focus ring, and small text link ink (`>= 4.5:1` on `#fafbfc` / `#ffffff`) |
| `accent.inkLightHover` | `#065F46` | Light-mode hover stop for filled `#047857` controls |
| `accent.fillLight` | `#059669` | Light-mode non-text dots, progress fills, and icon graphics (`>= 3:1` on `#fafbfc` / `#ffffff`) |
| `accent.surfaceWhite` | `#ffffff` | Light-mode elevated card / popover surface |

### Form-Field Borders (`FIELD_BORDER` — WCAG 1.4.11 >= 3:1)

| Token | Hex | HSL Channels | Usage |
| --- | --- | --- | --- |
| `FIELD_BORDER.light` | `#85888c` | `214 3% 54%` | Light-mode `--input` border (`>= 3:1` on `#fafbfc` and `#ffffff`) |
| `FIELD_BORDER.dark` | `#686b70` | `218 4% 42%` | Dark-mode `--input` border (`>= 3:1` on `#0e0f10` and `#181a1b`) |

---

## 2. Semantic Roles (`SEMANTIC_HEX`)

| Role | Tailwind Utility | CSS Variable | Dark Mode | Light Mode |
| --- | --- | --- | --- | --- |
| `background` | `bg-background` | `--background` | `#0e0f10` | `#fafbfc` |
| `foreground` | `text-foreground` | `--foreground` | `#fafbfc` | `#0e0f10` |
| `card` | `bg-card` | `--card` | `#181a1b` | `#ffffff` |
| `cardElevated` | `bg-card-elevated` | `--card-elevated` | `#282929` | `#ffffff` |
| `primary` | `bg-primary` / `text-primary` | `--primary` | `#34D399` (text `#0e0f10`) | `#047857` (text `#fafbfc`) |
| `secondary` | `bg-secondary` | `--secondary` | `#282929` | `#f4f5f5` |
| `muted` | `bg-muted` / `text-muted-foreground` | `--muted` / `--muted-foreground` | `#282929` / `#a3a5a8` | `#f4f5f5` / `#54575a` |
| `border` | `border-border` | `--border` | `#404245` | `#e5e6e7` |
| `input` | `border-input` | `--input` | `#686b70` (`218 4% 42%`) | `#85888c` (`214 3% 54%`) |
| `ring` | `ring-ring` | `--ring` | `#34D399` | `#047857` |
| `success` | `bg-success` / `text-success` | `--success` | `#34D399` (text `#0e0f10`) | `#047857` (text `#fafbfc`) |
| `destructive` | `bg-destructive` | `--destructive` | `#d5d6d7` (text `#0e0f10`) | `#404245` (text `#fafbfc`) |
| `warning` | `text-warning` | `--warning` | `#a3a5a8` | `#54575a` |

---

## 3. `kinetic` vs `kinetic-ink`

| Token | CSS Variable | Dark Mode | Light Mode | When to Use |
| --- | --- | --- | --- | --- |
| `bg-kinetic` / `border-kinetic` | `--kinetic-emerald` (`accentFill`) | `#34D399` | `#059669` | Non-text graphical fills: progress bars, active dots, chart lines, checkboxes |
| `text-kinetic-ink` | `--kinetic-emerald-ink` (`accentInk`) | `#34D399` | `#047857` | Text labels, links, and inline numerical readouts (`>= 4.5:1` on both grounds) |

---

## 4. Elevation Tokens (`--shadow-card`, `--shadow-elevated`)

| Token | Light Mode (`:root`) | Dark Mode (`.dark`) | Usage |
| --- | --- | --- | --- |
| `--shadow-card` | `0 0 0 1px hsl(var(--foreground) / 0.04), 0 2px 4px hsl(var(--foreground) / 0.05), 0 10px 24px -8px hsl(var(--foreground) / 0.10)` | `none` | `.milled-slab`, `shadow-card` |
| `--shadow-elevated` | `0 0 0 1px hsl(var(--foreground) / 0.06), 0 2px 4px hsl(var(--foreground) / 0.06), 0 12px 28px -6px hsl(var(--foreground) / 0.14)` | `none` | `.glass-hero`, `.glass-dialog`, `Toaster` (`shadow-elevated`), `shadow-elevated` |

---

## 5. Verified Contrast Ratios (`getContrastRatio`)

| Pair | Theme | Ratio | Standard |
| --- | --- | --- | --- |
| `#34D399` on `#0e0f10` (`primary` / `accentInk` on `background`) | Dark | `9.98:1` | WCAG AAA (`>= 7.0:1`) |
| `#34D399` on `#181a1b` (`primary` / `accentInk` on `card`) | Dark | `9.08:1` | WCAG AAA (`>= 7.0:1`) |
| `#0e0f10` on `#34D399` (`primaryForeground` on `primary`) | Dark | `9.98:1` | WCAG AAA (`>= 7.0:1`) |
| `#0e0f10` on `#10B981` (`primaryForeground` on `accent.hover`) | Dark | `7.56:1` | WCAG AAA (`>= 7.0:1`) |
| `#a3a5a8` on `#0e0f10` (`mutedForeground` on `background`) | Dark | `7.77:1` | WCAG AAA (`>= 7.0:1`) |
| `#a3a5a8` on `#181a1b` (`mutedForeground` on `card`) | Dark | `7.07:1` | WCAG AAA (`>= 7.0:1`) |
| `#686b70` on `#0e0f10` (`input` on `background`) | Dark | `3.59:1` | WCAG 1.4.11 (`>= 3.0:1`) |
| `#686b70` on `#181a1b` (`input` on `card`) | Dark | `3.26:1` | WCAG 1.4.11 (`>= 3.0:1`) |
| `#047857` on `#fafbfc` (`primary` / `accentInk` on `background`) | Light | `5.29:1` | WCAG AA (`>= 4.5:1`) |
| `#047857` on `#ffffff` (`primary` / `accentInk` on `card`) | Light | `5.48:1` | WCAG AA (`>= 4.5:1`) |
| `#fafbfc` on `#047857` (`primaryForeground` on `primary`) | Light | `5.29:1` | WCAG AA (`>= 4.5:1`) |
| `#fafbfc` on `#065F46` (`primaryForeground` on `accent.inkLightHover`) | Light | `7.42:1` | WCAG AAA (`>= 7.0:1`) |
| `#059669` on `#fafbfc` (`accentFill` dots/bars on `background`) | Light | `3.64:1` | WCAG 1.4.11 (`>= 3.0:1`) |
| `#059669` on `#ffffff` (`accentFill` dots/bars on `card`) | Light | `3.77:1` | WCAG 1.4.11 (`>= 3.0:1`) |
| `#54575a` on `#fafbfc` (`mutedForeground` on `background`) | Light | `7.02:1` | WCAG AAA (`>= 7.0:1`) |
| `#54575a` on `#ffffff` (`mutedForeground` on `card`) | Light | `7.27:1` | WCAG AAA (`>= 7.0:1`) |
| `#85888c` on `#fafbfc` (`input` on `background`) | Light | `3.44:1` | WCAG 1.4.11 (`>= 3.0:1`) |
| `#85888c` on `#ffffff` (`input` on `card`) | Light | `3.56:1` | WCAG 1.4.11 (`>= 3.0:1`) |

---

## 6. Rules

1. **Single Source of Truth:** Every color in CSS, Tailwind, `ThemeProvider`, Canvas, SVG, and Android widgets must trace back to [`src/tokens/colors.ts`](src/tokens/colors.ts).
2. **90/10 Balance & Dark CTA Text:** Keep ~90% of every screen in Woodsmoke surfaces and reserve Neon Emerald (`#34D399` dark / `#047857` light) for `<= 10%` high-signal actions/progress. Dark-mode `#34D399` filled controls MUST use `#0e0f10` (`text-primary-foreground`) text (`9.98:1`), never white text.
3. **Graphical vs Text Accent:** Use `text-kinetic-ink` (never `text-kinetic`) for text in light mode so contrast stays `>= 4.5:1` (`#047857`, `5.29:1` on `#fafbfc`), while `bg-kinetic` (`#059669` light / `#34D399` dark) is used for non-text dots, progress fills, and icons (`3.64:1` on `#fafbfc`, `3.77:1` on `#ffffff`).
4. **Form-Field Contrast:** `--input` uses `FIELD_BORDER` (`#85888c` light / `#686b70` dark) so input borders always meet WCAG 1.4.11 `>= 3:1` against both canvas and card surfaces.
5. **Disabled Controls:** Always use flat neutral `bg-muted text-muted-foreground` (never pale tints of `#34D399`).

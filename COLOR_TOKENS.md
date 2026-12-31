# Kinetic Color Tokens

Single source of truth: [`src/tokens/colors.ts`](src/tokens/colors.ts).

All CSS variables (`src/index.css`), Tailwind utilities (`tailwind.config.ts`), `ThemeProvider`, Canvas graphics, SVGs, and Android widget resources derive from [`src/tokens/colors.ts`](src/tokens/colors.ts). Hardcoded hex/rgba literals and arbitrary Tailwind palette classes are prohibited outside `src/tokens/`.

---

## 1. Palette (90% Woodsmoke / 10% Neon Emerald)

### Woodsmoke Surface Scale (`WOODSMOKE`)

| Token | Hex | Usage |
| --- | --- | --- |
| `woodsmoke-50` | `#fafbfc` | Light-mode canvas (`background`), light primary button text (`primaryForeground`) |
| `woodsmoke-100` | `#f4f5f5` | Light-mode `secondary`, `accent`, `muted`, `sidebarBackground` |
| `woodsmoke-200` | `#e5e6e7` | Light-mode `border`, `sidebarBorder`, dark `sidebarForeground` |
| `woodsmoke-300` | `#d5d6d7` | Light neutral high stop |
| `woodsmoke-400` | `#a3a3a3` | Dark-mode `mutedForeground` and neutral `warning` |
| `woodsmoke-500` | `#737373` | Neutral mid-tone stop |
| `woodsmoke-600` | `#54575a` | Light-mode `mutedForeground` and neutral `warning` |
| `woodsmoke-700` | `#262626` | Dark-mode hairline `border` and `sidebarBorder` |
| `woodsmoke-800` | `#1f1f1f` | Dark-mode `cardElevated`, `secondary`, `accent`, `muted`, `sidebarAccent` |
| `woodsmoke-900` | `#161616` | Dark-mode `card`, `popover` |
| `woodsmoke-950` | `#0a0a0a` | **Primary Dark Canvas** (`background` dark), dark `primaryForeground` on `#34D399` |

Additional dark-mode constants:
- `SURFACE_DARK_NAV`: `#121212` (`sidebarBackground` dark)
- `TEXT_DARK_MAIN`: `#f5f5f5` (`foreground`, `popoverForeground`, `secondaryForeground`, `accentForeground` dark)

### Neon Emerald Accent (`ACCENT`)

| Token | Hex | Usage |
| --- | --- | --- |
| `accent.DEFAULT` | `#34D399` | Dark-mode primary CTA fill, active dots, progress fills, focus rings, beacon markers |
| `accent.hover` | `#10B981` | Dark-mode hover stop for filled `#34D399` controls (`7.80:1` with `#0a0a0a`) |
| `accent.inkLight` | `#047857` | Light-mode primary CTA fill, focus ring, and small text link ink (`>= 4.5:1` on `#fafbfc` / `#ffffff`) |
| `accent.inkLightHover` | `#065F46` | Light-mode hover stop for filled `#047857` controls |
| `accent.fillLight` | `#059669` | Light-mode non-text dots, progress fills, and icon graphics (`>= 3:1` on `#fafbfc` / `#ffffff`) |
| `accent.surfaceWhite` | `#ffffff` | Light-mode elevated card / popover surface |

### Danger Indicator (`DANGER`)

| Token | Hex | Usage |
| --- | --- | --- |
| `DANGER.dark` | `#F87171` | Dark-mode `destructive` indicator (`7.16:1` on `#0a0a0a`, `6.54:1` on `#161616`) |
| `DANGER.light` | `#B91C1C` | Light-mode `destructive` indicator (`6.24:1` on `#fafbfc`, `6.47:1` on `#ffffff`) |

### Form-Field Borders (`FIELD_BORDER` — WCAG 1.4.11 >= 3:1)

| Token | Hex | Usage |
| --- | --- | --- |
| `FIELD_BORDER.light` | `#85888c` | Light-mode `--input` border (`>= 3:1` on `#fafbfc` and `#ffffff`) |
| `FIELD_BORDER.dark` | `#686b70` | Dark-mode `--input` border (`>= 3:1` on `#0a0a0a` and `#161616`) |

---

## 2. Semantic Roles (`SEMANTIC_HEX`)

| Role | Tailwind Utility | CSS Variable | Dark Mode | Light Mode |
| --- | --- | --- | --- | --- |
| `background` | `bg-background` | `--background` | `#0a0a0a` | `#fafbfc` |
| `foreground` | `text-foreground` | `--foreground` | `#f5f5f5` | `#0a0a0a` |
| `card` | `bg-card` | `--card` | `#161616` | `#ffffff` |
| `cardElevated` | `bg-card-elevated` | `--card-elevated` | `#1f1f1f` | `#ffffff` |
| `primary` | `bg-primary` / `text-primary` | `--primary` | `#34D399` (text `#0a0a0a`) | `#047857` (text `#fafbfc`) |
| `secondary` | `bg-secondary` | `--secondary` | `#1f1f1f` | `#f4f5f5` |
| `muted` | `bg-muted` / `text-muted-foreground` | `--muted` / `--muted-foreground` | `#1f1f1f` / `#a3a3a3` | `#f4f5f5` / `#54575a` |
| `border` | `border-border` | `--border` | `#262626` | `#e5e6e7` |
| `input` | `border-input` | `--input` | `#686b70` | `#85888c` |
| `ring` | `ring-ring` | `--ring` | `#34D399` | `#047857` |
| `success` | `bg-success` / `text-success` | `--success` | `#34D399` (text `#0a0a0a`) | `#047857` (text `#fafbfc`) |
| `destructive` | `bg-destructive` | `--destructive` | `#F87171` (text `#0a0a0a`) | `#B91C1C` (text `#fafbfc`) |
| `warning` | `text-warning` | `--warning` | `#a3a3a3` | `#54575a` |

---

## 3. `kinetic` vs `kinetic-ink`

| Token | CSS Variable | Dark Mode | Light Mode | When to Use |
| --- | --- | --- | --- | --- |
| `bg-kinetic` / `border-kinetic` | `--kinetic-emerald` (`accentFill`) | `#34D399` | `#059669` | Non-text graphical fills: progress bars, active dots, chart lines, checkboxes |
| `text-kinetic-ink` | `--kinetic-emerald-ink` (`accentInk`) | `#34D399` | `#047857` | Text labels, links, and inline numerical readouts (`>= 4.5:1` on both grounds) |

---

## 4. Verified Contrast Ratios (`getContrastRatio`)

| Pair | Theme | Ratio | Standard |
| --- | --- | --- | --- |
| `#34D399` on `#0a0a0a` (`primary` / `accentInk` on `background`) | Dark | `10.30:1` | WCAG AAA (`>= 7.0:1`) |
| `#34D399` on `#161616` (`primary` / `accentInk` on `card`) | Dark | `9.41:1` | WCAG AAA (`>= 7.0:1`) |
| `#0a0a0a` on `#34D399` (`primaryForeground` on `primary`) | Dark | `10.30:1` | WCAG AAA (`>= 7.0:1`) |
| `#0a0a0a` on `#10B981` (`primaryForeground` on `accent.hover`) | Dark | `7.80:1` | WCAG AAA (`>= 7.0:1`) |
| `#a3a3a3` on `#0a0a0a` (`mutedForeground` on `background`) | Dark | `7.85:1` | WCAG AAA (`>= 7.0:1`) |
| `#a3a3a3` on `#161616` (`mutedForeground` on `card`) | Dark | `7.17:1` | WCAG AAA (`>= 7.0:1`) |
| `#686b70` on `#0a0a0a` (`input` on `background`) | Dark | `3.70:1` | WCAG 1.4.11 (`>= 3.0:1`) |
| `#686b70` on `#161616` (`input` on `card`) | Dark | `3.38:1` | WCAG 1.4.11 (`>= 3.0:1`) |
| `#F87171` on `#0a0a0a` (`destructive` on `background`) | Dark | `7.16:1` | WCAG AAA (`>= 7.0:1`) |
| `#F87171` on `#161616` (`destructive` on `card`) | Dark | `6.54:1` | WCAG AA (`>= 4.5:1`) |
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
| `#B91C1C` on `#fafbfc` (`destructive` on `background`) | Light | `6.24:1` | WCAG AA (`>= 4.5:1`) |
| `#B91C1C` on `#ffffff` (`destructive` on `card`) | Light | `6.47:1` | WCAG AA (`>= 4.5:1`) |

---

## 5. Rules

1. **Single Source of Truth:** Every color in CSS, Tailwind, `ThemeProvider`, Canvas, SVG, and Android widgets must trace back to [`src/tokens/colors.ts`](src/tokens/colors.ts).
2. **90/10 Balance & Dark CTA Text:** Keep ~90% of every screen in Woodsmoke surfaces and reserve Neon Emerald (`#34D399` dark / `#047857` light) for `<= 10%` high-signal actions/progress. Dark-mode `#34D399` filled controls MUST use `#0a0a0a` (`text-primary-foreground`) text (`10.30:1`), never white text.
3. **Graphical vs Text Accent:** Use `text-kinetic-ink` (never `text-kinetic`) for text in light mode so contrast stays `>= 4.5:1` (`#047857`), while `bg-kinetic` (`#059669` light / `#34D399` dark) is used for non-text dots, progress fills, and icons.
4. **Form-Field Contrast:** `--input` uses `FIELD_BORDER` (`#85888c` light / `#686b70` dark) so input borders always meet WCAG 1.4.11 `>= 3:1` against both canvas and card surfaces.
5. **Disabled Controls:** Always use flat neutral `bg-muted text-muted-foreground` (never pale tints of `#34D399`).

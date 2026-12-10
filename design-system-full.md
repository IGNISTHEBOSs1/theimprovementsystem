# Design System – Kinetic

> **Purpose** – Single source of truth for Kinetic's visual tokens, typography, layout geometry, motion rules, and accessibility standards. All color tokens originate in **[src/tokens/colors.ts](file:///c:/Users/user/Documents/My%20stuff/theimprovementsystem/src/tokens/colors.ts)**.

---

## 1. Foundations

### 1.1 Brand & Product Invariants
- **90% Woodsmoke + 10% Softened Neon Tangerine**: Dark mode is the default canvas (`#0e0f10` ground, `#181a1b` cards, `#282929` elevated controls, `#404245` hairline borders). Softened Neon Tangerine (`#FF7B47`) is reserved for primary CTAs, active progress bars/dots, and focus accents.
- **No Unreachable Contrast**: Filled `#FF7B47` buttons/badges ALWAYS use `#0e0f10` (`woodsmoke-950`) text (`7.09:1`). Light mode uses `#fafafa` (`woodsmoke-50`) ground, `#ffffff` cards, `#54575a` (`woodsmoke-600`) secondary copy, and `#B83D0E` for accessible text/button fills (`>= 4.5:1`).
- **Intentional Minimalism & 6th-Grade Clarity**: Strip prompt jargon, filler prose, and decorative badges. Every interactive element must be self-explanatory.
- **Zero Gamification & Zero Streaks**: No hunter ranks, XP bars, flame counters, streak recovery prompts, or `"quest"` copy in user-facing UI.
- **No Unrequested Boxes Around Navigation Glyphs**: Back arrows and close buttons stay bare glyphs with a `min-h-[44px] min-w-[44px]` hit area; inactive navigation unmounts completely rather than rendering ghost placeholders.
- **Tactile Secondary Exits**: Dismissal/skip controls use legitimate `Button` variants (`outline`/`ghost`, `min-h-[44px]`), never bare underlined text links.

### 1.2 Centralized Color Architecture (`src/tokens/colors.ts`)
- `COLOR_PALETTE.woodsmoke`: `50: #fafafa`, `100: #f4f5f5`, `200: #e5e6e7`, `300: #d5d6d7`, `400: #a3a5a8`, `500: #737679`, `600: #54575a`, `700: #404245`, `800: #282929`, `900: #181a1b`, `950: #0e0f10`.
- `COLOR_PALETTE.tangerine`: `DEFAULT: #FF7B47`, `hover: #F26932`, `inkLight: #B83D0E`, `inkLightHover: #9A310A`, `surfaceWhite: #ffffff`.
- Consumed via `buildThemeCssVars()` in `ThemeProvider.tsx`, `COLOR_PALETTE` in `tailwind.config.ts`, `CANVAS_PALETTE` in `OnboardingGlobe.tsx`, `src/index.css` CSS variables, and synced into native Android widget `values/colors.xml` & `WidgetConeRenderer.java`.

### 1.3 Typography (`Inter` + `JetBrains Mono`)
- **UI Font**: `Inter` across all headings, labels, and body copy (`Orbitron` and `Instrument Serif` removed).
- **Numerals**: `JetBrains Mono` with `tabular-nums` for day counters, pace ratios, flex counts, and numeric readouts.
- **Strict Type Scale**:
  - `12px` (`text-[12px]` / `text-label`): Uppercase eyebrows, captions, form hints, secondary metadata.
  - `15px` (`text-[15px]` / `text-body`): Body copy, buttons, list item titles, inputs.
  - `20px` (`text-[20px]` / `text-title`): Card & section titles, empty-state headers.
  - `40px` (`text-[40px]` / `text-hero`): Hero numbers & display headlines.

### 1.4 Radii, Spacing & Depth
- **Radii**: `12px` (`rounded-[12px]`) for controls (buttons, inputs, tabs, badges); `20px` (`rounded-[20px]`) for cards and sections.
- **Spacing**: 8pt grid (`gap-2`, `gap-4`, `p-5`) with shared `px-5` (`20px`) horizontal page margins on mobile.
- **Depth**: Hairline `1px` borders (`border-border`). No drop shadows except the elevated primary slide-to-complete card (`glass-hero`).
- **Disabled Buttons**: Flat neutral `bg-muted text-muted-foreground` (never pale tints of `#FF7B47`).

### 1.5 Motion & Accessibility
- **Functional Motion Only**: `150ms` `ease-out` transitions for slide-to-complete wavefront, checkbox completion, and press scale (`active:scale-[0.98]`), respecting `prefers-reduced-motion`.
- **Touch Targets**: Minimum `44×44px` (`min-h-[44px]`) across all interactive controls, links, toggles, and navigation buttons.
- **Contrast Enforcement**: Verified programmatically in `src/lib/__tests__/colorTokens.test.ts` (`WCAG AA >= 4.5:1` across dark and light semantic pairs).

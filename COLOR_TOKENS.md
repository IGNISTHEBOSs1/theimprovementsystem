# Color Tokens

Canonical single-source-of-truth color architecture for **Kinetic**.

Every color in CSS variables (`src/index.css`), Tailwind utilities (`tailwind.config.ts`), `ThemeProvider`, HTML Canvas (`OnboardingGlobe`), SVGs, error boundaries, PWA manifest (`public/site.webmanifest`), and native Android widgets originates from **[src/tokens/colors.ts](file:///c:/Users/user/Documents/My%20stuff/theimprovementsystem/src/tokens/colors.ts)**.

---

## Palette (90% Woodsmoke / 10% Softened Neon Tangerine)

### Primary Scale (`90%` of surfaces) — `WOODSMOKE`
| Stop | Hex | Role |
|---|---|---|
| `woodsmoke-50` | `#fafafa` | Light canvas / Dark primary text |
| `woodsmoke-100` | `#f4f5f5` | Light secondary / muted surface |
| `woodsmoke-200` | `#e5e6e7` | Light hairline border |
| `woodsmoke-300` | `#d5d6d7` | Light input border / Dark neutral destructive ink |
| `woodsmoke-400` | `#a3a5a8` | Dark secondary (`muted-foreground`) text |
| `woodsmoke-500` | `#737679` | Neutral stroke / mid-grey stop |
| `woodsmoke-600` | `#54575a` | Light secondary (`muted-foreground`) text |
| `woodsmoke-700` | `#404245` | Dark hairline border (`border`) |
| `woodsmoke-800` | `#282929` | Dark elevated control / muted surface |
| `woodsmoke-900` | `#181a1b` | Dark card surface (`card`, `popover`) |
| `woodsmoke-950` | `#0e0f10` | **Primary App Ground** (`background` dark) & text on `#FF7B47` |

### Accent (`10%` of viewport) — `TANGERINE`
| Token | Hex | Role |
|---|---|---|
| `tangerine.DEFAULT` | `#FF7B47` | Softened Neon Tangerine accent (dark primary buttons, active dots, progress fills, rings) |
| `tangerine.hover` | `#F26932` | Hover stop for filled Tangerine controls |
| `tangerine.inkLight` | `#B83D0E` | Light-mode primary CTA & text link ink (`>= 4.5:1` on `#fafafa`/`#ffffff` with `#fafafa` text) |
| `tangerine.inkLightHover` | `#9A310A` | Light-mode hover stop |
| `tangerine.surfaceWhite` | `#ffffff` | Light-mode card surface |

---

## Semantic Role Mapping

| Semantic name | Tailwind utility | CSS variable | Dark (`#0e0f10` default) | Light (`#fafafa`) |
|---|---|---|---|---|
| background | `bg-background` | `--background` | `#0e0f10` (`woodsmoke-950`) | `#fafafa` (`woodsmoke-50`) |
| card / popover | `bg-card` / `bg-popover` | `--card` / `--popover` | `#181a1b` (`woodsmoke-900`) | `#ffffff` |
| card-elevated | `bg-card-elevated` | `--card-elevated` | `#282929` (`woodsmoke-800`) | `#ffffff` |
| border | `border-border` | `--border` | `#404245` (`woodsmoke-700`) | `#e5e6e7` (`woodsmoke-200`) |
| foreground | `text-foreground` | `--foreground` | `#fafafa` (`woodsmoke-50`) | `#0e0f10` (`woodsmoke-950`) |
| muted / secondary | `bg-muted` / `text-muted-foreground` | `--muted` / `--muted-foreground` | `#282929` / `#a3a5a8` | `#f4f5f5` / `#54575a` |
| primary | `bg-primary` / `text-primary` | `--primary` | `#FF7B47` (text `#0e0f10`) | `#B83D0E` (text `#fafafa`) |
| success | `bg-success` / `text-success` | `--success` | `#FF7B47` | `#B83D0E` |
| warning | `bg-warning` / `text-warning` | `--warning` | `#a3a5a8` (neutral) | `#54575a` (neutral) |
| destructive | `bg-destructive` / `text-destructive` | `--destructive` | `#d5d6d7` (neutral) | `#404245` (neutral) |

---

## Non-Negotiable Rules
1. **Single Source of Truth:** Edit `src/tokens/colors.ts` to test or change any color globally. Never hardcode hex literals, `rgba(...)`, or arbitrary Tailwind color classes (`emerald-*`, `blue-*`, `red-*`, `amber-*`, `rose-*`, `zinc-*`, `slate-*`, `gray-*`, `purple-*`) in components or stylesheets.
2. **Contrast & 90/10 Balance:** Keep ~90% of every screen in Woodsmoke surfaces and reserve Softened Neon Tangerine (`#FF7B47`) for <=10% high-signal actions/progress. Filled `#FF7B47` buttons MUST use `#0e0f10` (`text-primary-foreground`) text (`7.09:1` contrast) — never white text on `#FF7B47`. Disabled buttons use flat neutral `bg-muted text-muted-foreground`.
3. **Verification:** Enforced by `src/lib/__tests__/colorTokens.test.ts` (run via `npm test`).

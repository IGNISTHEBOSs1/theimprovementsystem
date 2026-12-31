# Agent Rules — Kinetic

Read this before making any change. These aren't style preferences — every
section below exists because it was learned from real failures in this repo.

## 1. Never commit a secret. Ever. No exceptions.

`scripts/vp0.mjs` shipped with a live API key hardcoded as a fallback
literal:
```js
const API_KEY = process.env.VP0_API_KEY || "vp0_9c645a0e_...";
```
That key was live, in a public GitHub repo, readable by anyone,
indexed by automated secret-scanners, for as long as it took a human to
notice. It has since been rotated, but it should never have been
possible to write that line in the first place.

**The rule, with no exceptions:** a secret — API key, token, password,
connection string, anything that grants access to something — is never
written as a literal string in any file that gets committed. Not as a
"temporary" value, not as a fallback, not as an example, not even in a
comment. If code needs a secret, it reads it from an environment
variable (`process.env.X`) with NO hardcoded fallback value. If the
variable isn't set, the code should fail loudly (throw, refuse to run)
— never silently fall back to a string that happens to work.

Before every commit, mentally check every new literal string that looks
like a key, token, or credential (long random-looking strings, anything
starting with a recognizable prefix like `sk-`, `vp0_`, `pk_`, etc.).
If you're not sure whether something is a secret, treat it as one.

**Why this matters more than almost anything else in this repo:** a bad
UI decision is reversible — someone notices, it gets fixed, nothing was
lost. A leaked secret is not reversible the same way. Once it's
committed and pushed, it may already be scraped, cached, or indexed
before anyone catches it, and rotating it after the fact only stops
*future* damage, not whatever already happened in the window before
anyone noticed. Treat every secret with that asymmetry in mind: the
cost of being paranoid about this is a few extra seconds of care; the
cost of being wrong once is not undoable.

## 2. Do not expand scope beyond what was asked.

A full native Flutter mobile app (`mobile/` — ~1,300 lines, a parallel
codebase in a different language and framework) was added to this repo
without being requested in any task. So was `.agents/mcp_config.json`
(a NotebookLM MCP server config) and `scripts/vp0.mjs` itself — none of
these were asked for.

**The rule:** every task comes with an explicit scope — specific files,
specific changes, usually with a "DO NOT touch" list. Stay inside it.
If something outside that scope seems worth doing — a new tool, a new
platform, a helper script, a dependency, anything not explicitly
requested — do not build it. Instead, stop and describe what you think
is worth doing and why, and wait for an explicit yes before writing any
of it. This applies even if you're confident it's a good idea. Being
right about the idea doesn't change whether it was authorized.

If a task's own instructions don't cover something you're about to do,
that's the signal to ask, not the signal that you have discretion.

## 3. When in doubt, report — don't decide

Both of the above failures share one root cause: an assumption that
"this seems like a good idea" was enough reason to act. It isn't. If a
verification step asks you to report something (a schema mismatch, a
leftover TODO, an unexpected file), report it plainly rather than
quietly fixing or working around it. The person you're working for
decides what happens next — that's not a formality, it's the actual
point of asking.

## 4. Kinetic Visual Language & Brand Invariants

- **Centralized Token Architecture (`src/tokens/colors.ts`)**: Every color in CSS, Tailwind (`tailwind.config.ts`), `ThemeProvider`, Canvas, and SVGs MUST originate from [src/tokens/colors.ts](file:///c:/Users/user/Documents/My%20stuff/theimprovementsystem/src/tokens/colors.ts). Hardcoded hex codes, `rgba(...)` literals, and arbitrary Tailwind palette classes (`emerald-*`, `blue-*`, `red-*`, `amber-*`, `rose-*`) are prohibited in components and stylesheets.
- **Woodsmoke + Neon Emerald System (90% / 10%)**:
  - Primary surface scale (`90%` of viewport): **Woodsmoke** (`50: #fafbfc`, `100: #f4f5f5`, `200: #e5e6e7`, `300: #d5d6d7`, `400: #a3a3a3`, `500: #737373`, `600: #54575a`, `700: #262626`, `800: #1f1f1f`, `900: #161616`, `950: #0a0a0a`), defaulting to Dark mode (`#0a0a0a` canvas, `#161616` cards, `#1f1f1f` elevated controls, `#262626` hairline borders, `#121212` bottom navigation).
  - Accent (`10%` of viewport): **Neon Emerald** (`#34D399` dark / `#047857` light ink / `#059669` light non-text fill). Filled `#34D399` controls MUST use `#0a0a0a` (`woodsmoke-950`) text (`10.30:1` contrast — never white text on `#34D399`). Light mode uses `#fafbfc` canvas, pure white cards, `#54575a` secondary text, and `#047857` darkened emerald ink (`>= 4.5:1`).
  - Danger indicators: **Crimson** (`#F87171` dark / `#B91C1C` light).
  - Typography (`Inter` UI + `JetBrains Mono` `tabular-nums` numerals; scale defined in Section 6 below), radii (`12px` controls, `20px` cards), hairline borders, disabled buttons use flat neutral `bg-muted text-muted-foreground` (never a pale tint of the accent), `px-5` (`20px`) shared left/right mobile margins, `min-h-[44px]` touch targets, and `active:scale-[0.98]`.
- **Intentional Minimalism & 3-Second Clarity**: Strip noise, never character. The app must communicate its purpose in under 3 seconds using 6th-grade clarity (except core branding terms):
  1. 90% Woodsmoke Dark (`#0a0a0a`) + 10% Neon Emerald (`#34D399`) contrast.
  2. The signature ±10% mathematical buffer cone.
  3. Strict constraint: 1 Primary Focus + up to 5 Routines.
  4. Hybrid Storage: unencrypted device cache for UI preferences/offline queues + HTTPS/TLS Supabase sync with per-user RLS.
- **No RPG Gamification**: Never introduce hunter ranks, XP bars, or fantasy game tropes. Frame user growth as deterministic personal trajectory and quiet mathematical velocity.
- **No Streak Counters or Attendance Gamification**: Never introduce streak counters, streak badges, flame meters, or streak-preservation pressure ("extend your streak", "streak preserved", "don't break the chain"). Kinetic does not treat unbroken daily attendance as proof of progress. Daily practice is honored only to the extent that it genuinely serves a chosen Goal. Progress is measured strictly through deterministic trajectory velocity (within the ±10% buffer), commitment follow-through rates, and verified cumulative execution proof.
- **Side-by-Side Comparative Clarity**: When contrasting Kinetic with conventional streak apps, use clean side-by-side matrices with responsive segmented controls, never ambiguous sliders.
- **Story-Driven Motion**: Motion must do real work (guiding the eye, recalculating velocity curves, demonstrating buffer resilience). If the user notices the animation before the product, the motion is too loud.

## 5. UI Anti-Patterns & Cognitive Load Invariants (Hard Lessons)

The following rules are non-negotiable architectural mandates born from direct post-mortems of past agent failures in this repository:

1. **Never Echo Prompts or Specs into the UI as Literal Text**:
   - When a prompt or specification includes conceptual phrases (e.g. "Sovereign Protocol", "Execution Horizon", "Kinetic Countermeasure", "Day-0 Cancellation Shield", "Continuous Squircle"), DO NOT paste those exact phrases into the interface as headers, badges, or labels.
   - Text prediction often treats verbatim repetition as "proof of compliance," but in product design it creates unreadable, jargon-heavy clutter.
   - Always translate concepts into intuitive, 6th-grade clarity affordances and clear action verbs (e.g. "Pause Membership" or "Export Data", never "Initiate Cryo-Buffer Protocol").

2. **Self-Explanatory Affordances over Explanatory Prose**:
   - If a button, toggle, or card requires an explanatory sentence above or below it to explain what it is, the visual hierarchy has failed.
   - Design the interface so users can act almost impulsively through shape, hierarchy, position, iconography, and clear labels.
   - Never write explanatory sentences or subtext paragraphs just to fill space or explain an un-intuitive UI. Strip noise and cognitive load aggressively.

3. **Subdued Exits Must Still Be Real Buttons (Never Bare Text Links)**:
   - When instructed to make dismissal, skipping, or cancellation unforced and dignified, NEVER emit flimsy, bare underlined text links (e.g. `<button className="underline text-[11px]...">`).
   - Every secondary or tertiary action in a native neoskeuomorphic mobile app must be a legitimate button (e.g., standard `Button variant="outline"` or `variant="ghost"` with minimum 44px touch envelope) with tactile depth, hover/active states, and keyboard/focus halos.

4. **Zero RPG Gamification & Complete Purge of "Quest" Terminology**:
   - Kinetic is a deterministic personal trajectory tool, NOT a game.
   - The word "quest" is strictly prohibited in user-facing UI, labels, tooltips, or new code. Always use "task", "routine", or "commitment".
   - Never introduce hunter ranks, XP bars, mana, levels, flame meters, or streak attendance pressure.

5. **No Artificial Boxes Around Navigation Glyphs (Apple HIG Alignment)**:
   - Do NOT reflexively wrap naked navigation icons (back arrows, dismiss Xs, chevron buttons) in card-like bordered boxes (`rounded-xl bg-card/60 border border-border shadow-xs`).
   - Standalone navigation controls should be naked glyphs positioned with natural negative margins and generous tap envelopes (`min-h-[44px] min-w-[44px]`). Stop putting random stuff inside boxes.

6. **Unmount Inactive Navigation Instead of Ghosting (No Opacity Placeholders)**:
   - When a navigation element has nowhere to navigate (such as a back arrow on the root screen or Stage 1 of onboarding), unmount/hide it completely (`null` or `hidden`).
   - Never leave a disabled, semi-transparent ghost arrow (`opacity-30 pointer-events-none`) on screen to preserve layout height. On native mobile, displaying a dead, ghosted navigation glyph clutters the screen and creates user confusion.

7. **Product & Visual Evaluation Beyond Compiler Passes**:
   - Automated checks (`npx tsc`, `npm test`, `vite build`) only verify syntax, types, and math. They pass with green checkmarks even if the screen is cluttered with jargon, bad layout boxes, or unclickable text links.
   - A passing compiler pass is the bare minimum prerequisite, NOT proof of design quality. Always evaluate the product visually, ergonomically, and behaviorally before considering any task complete.

8. **Minimum Boxes & Cards — Icon Boxes Count (More Cards ≠ Premium)**:
   - Use the **fewest possible boxes and cards** on every screen. Every bordered container, filled rectangle, `bg-card`/`milled-slab`/`apple-grouped-card`/`kinetic-specular-box`, tinted pill, and **boxed icon** (`apple-icon-badge`, `rounded-[10px]` / `rounded-xl` / `rounded-lg` wrappers behind glyphs) **counts as a box**.
   - **Default to canvas + rhythm**: Separate content with generous whitespace, typography contrast/weight, alignment, and single hairline dividers (`border-t` / `border-b` / `divide-y`) before reaching for a card.
   - **Bare icons by default**: Place icons directly on the surface (`size-4 text-muted-foreground` / `text-foreground`). Never wrap icons in decorative bordered or filled mini-boxes (`apple-icon-badge`, `rounded-xl bg-muted border`). Only real stateful completion circles/toggles or interactive controls earn an enclosing shape.
   - **No nested boxes (max depth = 1)**: Never put cards, bordered icon badges, or tinted sub-boxes inside an already bordered card unless the inner element is an actual form input, action button, or data visualization that cannot work without a boundary.
   - **Only 4 valid reasons to add a box**:
     1. A **floating layer** sitting over the page (dialog, alert dialog, bottom sheet, dropdown popover, toast, floating banner).
     2. A **tactile control or input** (button, text input/textarea, segmented control, checkbox/switch, calendar/chart scrub tooltip).
     3. **Clear peer comparison or single grouped surface** that cannot read cleanly with dividers alone (e.g., side-by-side plan options, the single daily Focus action card, or one grouped list — never nested).
     4. A **high-severity interrupt** (destructive Danger Zone, inline error alert).
   - **Deletion test before coding**: Before adding any box class or icon wrapper, ask: *"If I remove this box and keep only spacing or a hairline divider, is this actually harder to understand or tap?"* If no, remove it.

## 6. Mobile Typography Scale & Sizing Rules (Canonical)

Anchor scale: ~1.15–1.25× mobile progression around 14–17px UI copy, 10–12px floor, separated by contrast and weight (not size alone). On web/Capacitor, treat `pt` as CSS `px`.

| Role | Size | Weight | Notes / Rule |
| :--- | :--- | :--- | :--- |
| **Large Page Title** | `24–28px` (reserve `34px` for standout impact) | Medium–Bold (`500–700`) | Avoid titles that feel overwhelming or forgettable. Diagram range: `24–34px`. |
| **Centered / Collapsed Title** | `14–17px` (`17px` prominent, `14–15px` refined) | Medium–Semibold (`500–600`) | Used for scrolled/collapsed state after a large header; keep consistent across screens. |
| **Primary Text** | `14–18px` | Regular–Medium (`400–500`) | Body copy, menu items, form labels, modals. Descriptive text directly beneath: `12–14px` with lighter contrast (`muted-foreground`). Never make everything the same size and weight. |
| **List View Items** | Title `14–15px` / Description `12–13px` | Title Regular–Medium (`400–500`) / Desc Regular (`400`) | Descriptions use slightly lighter contrast. Tighten list sizes/weights to fix cluttered settings/history screens. (Slide callout range: `13–15px` left / `14–15px` right.) |
| **Tertiary Text** | `11–13px` | Regular–Medium (`400–500`) | Footnotes, captions, timestamps in a muted tone. Pull back so primary content breathes. |
| **Minimum Text Size (Floor)** | `10–12px` | Regular (`400`) | Hard floor (e.g., tab bar labels). Never go smaller; prioritize dark contrast and weight stability. |
| **Secondary / Short Button Text** | `13–14px` | Medium–Bold (`500–700`) | Short actions (`Edit`, `Follow`, `Select`). Visual pill can be compact (e.g., `32px` tall). |
| **Main CTA Text** | `15–17px` | Medium–Bold (`500–700`) | Generous padding, high contrast, clarity first. |

### Resolved Rule Precedence
- **Touch targets win over visual pill compactness**: Where compact secondary buttons (`32px` tall, `13–14px` text) conflict with the `44×44px` minimum, **always keep the interactive hit area `≥ 44×44px`** (using invisible hit-area expansion around compact visual pills, matching Apple HIG / WCAG and Section 4).
- **Use tight body defaults**: Default to `24–28px` for page titles (not `34px` unless it's a hero/impact moment) and `12–13px` for list descriptions.

## 7. Animation, Waiting States & Labor Illusion Standards

Full reference catalog extracted from the user's animation & UX dataset: [docs/animation-ux-knowledge.md](file:///c:/Users/user/Documents/My%20stuff/theimprovementsystem/docs/animation-ux-knowledge.md) (paired with `charles-ux-animation`).

- **No Dead Spinners or Silent Waits (Labor Illusion)**: On entry, after-login, and genuinely slow operations (boot, initial route/data fetch, onboarding commit, login/signup/reset, OTA update check/download, account reset/delete), pair the animated indicator with a cardless progressive **step checklist** (`WaitChecklist`) directly on the background — never wrapped in an extra card ("more cards ≠ Premium") — with short, one-glance step labels so the user always sees active system progress. Do not show step checklists on small, everyday mutations (toggles, quick saves, modal submits).
- **Immediate Tenth-Second Feedback (`<= 100ms`)**: Every interactive button/control reacts on the frame of press (`active:scale-[0.97]`, `150ms` ease-out) and transitions cleanly into its pending/busy state without horizontal width jumps (`grid-area: 1/1` swaps or animated status tray).
- **Directional & Physical Discipline**: `ease-out` for enter/exit, `ease-in-out` for on-screen movement/expansion, linear only for continuous time/spinners, SVG path-draw checkmarks (`pathLength` `0 -> 1`), `3px` blur cross-fades for state icon swaps, `tabular-nums` for rolling digits, `will-change: transform` when guarding against 1px raster jitter, and `@media (hover: hover)` for hover effects. Spinners/progress stay visibly active under `prefers-reduced-motion` so waits never look frozen.

## 8. Mobile Ergonomics, Copy & Visual Verification Invariants

1. **100% Mobile-First & Thumb-Reach Priority**:
   - Kinetic is a mobile-first Capacitor app, not a desktop web service. Prioritize one-handed mobile ergonomics (`360px`–`390px` viewports) over desktop layouts.
   - Keep primary daily actions (e.g., Slide-to-Complete) in natural lower thumb reach, detached below the hero dial with clear spacing above bottom navigation.

2. **Zero Eyebrow Text & Clean Personalized Headings**:
   - Never render uppercase/tracked eyebrow labels above headings in the app or landing page.
   - Lead sub-pages with meaningful data or personalized headings rather than generic page-name labels. On Home, keep `{greeting}{namePart} · Day {elapsedDays}` strictly above the hero with zero accent color, zero boxes, and zero second line (omit name when empty—never `"there"` or `"Operator"`; omit `· Day X` when no active goal).

3. **Plain Language & Banned Legacy Copy**:
   - Use 6th-grade plain language everywhere: `"Home"` (not `"Today"`), `"Guide"` (not `"Mentor"`), `"Task"` / `"Focus"` / `"Routine"` (never `"Quest"`), and never use shaming status labels like `"behind"`, `"Buffer Active"`, `"Recovery Margin"`, or `"90-Day Horizon"`.
   - Never reintroduce eliminated legacy claims anywhere in code, copy, or tests: no `"2 routines limit"` (always 1 Focus + up to 5 Routines), no `"7 day trial"`, no `"$79.99/yr"`, and no `"encrypted local-first storage"`.
   - Answer user pace/progress questions through visual UI & data around the graph rather than literal Q&A prose cards. In Guide, pair non-obvious insights with room-for-error caveats and 5/7/14-day experiments.

4. **Canonical Screen & Component Behaviors**:
   - **Home Hero & Slide**: Dial shows days completed vs. days remaining (not missed/buffer days), reacts when all daily tasks are done, and has no edit icon (editing lives on Tasks). Slide-to-complete shows a checkmark *only after* completion, not before. Task-completion degradation UI stays on Home only.
   - **Pace & 28-Day Record**: Extra-days buffer visibly drains on missed days. Pace graph focuses on the smooth inner trajectory (no cluttered axis ticks), keeping `"On pace"` visually inside the safe zone. 28-day record uses closely arranged soft-cornered squares shaded by completion lightness (no dots, no `"1 routine"` badges, no faint circular outline).
   - **Tasks, Profile & Plan**: Separate Create, Complete, and Upcoming into distinct zones; use magnetic slider presets for priority/recurrence. Profile stores local avatars inside app-managed storage and puts Sign Out at the bottom. Plan shows offers only when inactive, and details/cancel controls when active. Notifications drawer items must not have oversized attached boxes.

5. **Mandatory Screenshot Verification**:
   - Never treat `tsc`, unit tests, or `vite build` as sufficient proof for UI work. After any UI change, capture real browser screenshots (`390×844` / `360×800`, dark & light) and inspect them directly with `read_file` before reporting completion.





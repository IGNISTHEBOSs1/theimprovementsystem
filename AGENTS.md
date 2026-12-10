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
- **Woodsmoke + Softened Neon Tangerine System (90% / 10%)**:
  - Primary surface scale (`90%` of viewport): **Woodsmoke** (`50: #fafafa`, `100: #f4f5f5`, `200: #e5e6e7`, `300: #d5d6d7`, `400: #a3a5a8`, `500: #737679`, `600: #54575a`, `700: #404245`, `800: #282929`, `900: #181a1b`, `950: #0e0f10`), defaulting to Dark mode (`#0e0f10` canvas, `#181a1b` cards, `#282929` elevated controls, `#404245` hairline borders).
  - Accent (`10%` of viewport): **Softened Neon Tangerine** (`#FF7B47`). Filled `#FF7B47` controls MUST use `#0e0f10` (`woodsmoke-950`) text (`7.09:1` contrast — never white text on `#FF7B47`). Light mode uses `woodsmoke-50` (`#fafafa`) canvas, crisp white cards, `woodsmoke-600` (`#54575a`) secondary text, and accessible darkened tangerine ink (`#B83D0E`) for light-background text/buttons (`>= 4.5:1`).
  - Typography (`Inter` UI + `JetBrains Mono` `tabular-nums` numerals; sizes `12`, `15`, `20`, `40`), radii (`12px` controls, `20px` cards), hairline borders (no drop shadows except the slide card), disabled buttons use flat neutral `bg-muted text-muted-foreground` (never a pale tint of the accent), `px-5` (`20px`) shared left/right mobile margins, `min-h-[44px]` touch targets, and `active:scale-[0.98]`.
- **Intentional Minimalism & 3-Second Clarity**: Strip noise, never character. The app must communicate its purpose in under 3 seconds using 6th-grade clarity (except core branding terms):
  1. 90% Woodsmoke Dark (`#0e0f10`) + 10% Softened Neon Tangerine (`#FF7B47`) contrast.
  2. The signature ±10% mathematical buffer cone.
  3. Strict constraint: 1 Primary Focus + up to 5 Routines.
  4. Hybrid Storage: unencrypted device cache for UI preferences + HTTPS/TLS Supabase sync with per-user RLS.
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



# Kinetic Animation, Micro-Interaction & Waiting UX Knowledge Base

> Extracted and synthesized from `c:\Users\user\Downloads\dataset_instagram-reels-bulk-transcription_2026-12-27_14-08-33-467.html` alongside `charles-ux-animation` so every session in this repo can apply these exact principles consistently.

---

## 1. Core Principles for Waiting States, Speed & Perceived Performance (`DhUZ49IRRj7`, `Dgz3A-WSu2P`, `Dgsuu7HOfMY`, `Dgqq-6nhYlf`)

1. **The Labor Illusion (`DhUZ49IRRj7`)**
   - Remove bare, silent spinners wherever the user waits.
   - Display a step-by-step **text checklist** below the loading graphic showing what the system is actively doing (even when steps are hardcoded or deterministic pipeline labels).
   - Users feel the system is working harder, faster, and more personally when they can read live progressive steps instead of staring at a dead spinner.
2. **Eliminate Uncertain Waits (`DhUZ49IRRj7`)**
   - Show step counts (`2 of 4`), active stage text, or time remaining rather than ambiguous infinite loops.
3. **The Tenth-Second Rule (`DhUZ49IRRj7`)**
   - Every tap, click, or action button MUST react within **100ms** (`0.1s`) visually (press scale + immediate busy/optimistic state), even when the underlying network request takes longer.
4. **Doherty Threshold (`<= 400ms`, `Dgsuu7HOfMY`, `Df7ehKURrLy`, `DgtLoz2p3c7`)**
   - Systems feel instantaneous under `400ms`. Beyond quick responses, keep immediate visual continuity via optimistic UI (`DgvHJZ9Budk`), skeleton screens (`DhUZ49IRRj7`, `Dgz3A-WSu2P`), or progressive labor-illusion checklists.
5. **Skeleton Screens That Cross-Fade (`DhUZ49IRRj7`, `Dgz3A-WSu2P`)**
   - Placeholders mirror real content geometry so UI feels preloaded (`CLS = 0`), then transition into real content cleanly rather than flashing off in one harsh frame.
6. **Optimistic UI (`DhUZ49IRRj7`, `DgvHJZ9Budk`)**
   - Reflect reversible actions (task checks, toggles, edits) immediately on frame 1 while background sync finishes; roll back clearly with a recovery action if the server rejects.
7. **Postel's Law, Recognition Over Recall, Inline Validation, Defaults & Progressive Disclosure (`DhUZ49IRRj7`)**
   - Accept messy human input and normalize it cleanly on the client.
   - Show live input feedback as the user types (`Dgz3A-WSu2P`), not only after submit.
   - Pre-select sensible defaults, keep top 3 choices visible, and progressively disclose advanced controls.

---

## 2. Interface Motion Rules (`DgQVS1SR235`, `Dgsuu7HOfMY`)

| Rule | Exact Specification | Source Reel |
| :--- | :--- | :--- |
| **Tactile Button Press** | Scale buttons to **`0.97`** (`0.96–0.97`, never below `0.95`) over `~150ms` ease-out | `DgQVS1SR235` |
| **Never Scale from Zero** | Enter from `scale(0.95)`–`scale(0.97)` with `opacity: 0`, never `scale(0)` | `DgQVS1SR235` |
| **Origin-Aware Popovers** | Grow popovers/menus/dropdowns from their trigger anchor (`transform-origin`) | `DgQVS1SR235`, `Df7ehKURrLy` |
| **Keep Animations Fast** | Product UI transitions stay `100–300ms` (exits 20–30% faster than entrances) | `DgQVS1SR235` |
| **Do Not Animate Keyboard Moves** | Arrow keys, command menus, shortcuts (`⌘K`), and high-frequency toggles switch instantly | `DgQVS1SR235` |
| **Frequency of Use** | The more often an action is performed, the less (or shorter) it animates | `DgQVS1SR235`, `Dgsuu7HOfMY`, `DfphRvFBx54` |
| **Stationary Hover Parent** | Put hover triggers on an unmoving parent wrapper; animate the child so cursors never flicker | `DgQVS1SR235` |
| **Disable Hover on Touch** | Gate hover effects behind `@media (hover: hover) and (pointer: fine)` | `DgQVS1SR235` |
| **Enlarge Small Hit Areas** | Expand tap targets via pseudo-element (`>= 44×44px` mobile / `40×40px` desktop) | `DgQVS1SR235`, `DfphRvFBx54` |
| **Icon Morph with Blur** | Cross-fade changing icons through a **`~3px` blur** + deep scale (`0.3 -> 1`), avoiding glitchy hard swaps | `DgQVS1SR235`, `Dgsuu7HOfMY` |
| **Swap Elements in Place** | Stack leaving & entering labels/spinners/checks in one grid cell (`grid-area: 1/1`) so layout width never jumps | `DgQVS1SR235` |
| **Directional Curves** | **`ease-out`** for enter & exit responsiveness; **`ease-in-out`** (`cubic-bezier(0.77, 0, 0.175, 1)`) for elements moving/resizing on screen; linear only for continuous time/spinners | `DgQVS1SR235` |
| **Chained Stagger** | Stagger related arrivals (`30–50ms` for homogeneous rows up to first 6; `80–100ms` for structural pieces) | `DgQVS1SR235` |
| **Move Along Arcs + Lift** | For multi-axis travel (`> 40px` on X & Y), curve off the straight path (10–20% peak) with subtle mid-flight scale + shadow elevation | `DgQVS1SR235`, `DfphRvFBx54` |
| **GPU Layer Stability** | Add **`will-change: transform`** selectively to elements that jitter 1px from CPU/GPU raster swaps | `DgQVS1SR235` |
| **Tooltip Chaining** | Animate only the first tooltip after hover delay; neighboring tooltips open instantaneously (`data-instant` / `skipDelayDuration`) | `DgQVS1SR235` |
| **Stage Focus & Mask Reveals** | Dim inactive siblings/scrim when focusing one element; use `clip-path` wipes / gradient `mask-image` rather than flat opacity where direction matters | `Dgsuu7HOfMY` |
| **Interruptible Motion** | Never lock user input while animating; springs & CSS transitions turn around smoothly from current position/velocity | `Df7ehKURrLy`, `DgtLoz2p3c7`, `DgvHJZ9Budk` |

---

## 3. Named Signature Micro-Interactions (`DhB18uut7Kn`, `Dgz3A-WSu2P`, `Dgsuu7HOfMY`)

1. **Checkmark Draw (`DhB18uut7Kn`)**: Ring closes around completion circle while the check SVG stroke draws (`pathLength: 0 -> 1`) smoothly.
2. **Number Odometer (`DhB18uut7Kn`, `DgQVS1SR235`, `DgtLoz2p3c7`)**: Each digit sits in a masked `overflow: hidden` column (`tabular-nums`) and rolls vertically (`translateY`) up on increment / down on decrement.
3. **Dark Mode Origin Wipe (`DhB18uut7Kn`, `Dgz3A-WSu2P`)**: New theme radiates outward like ink from the exact coordinates of the theme toggle click (with transitions disabled during non-wipe repaints).
4. **Connected Progress Indicators (`Dgz3A-WSu2P`)**: Completed nodes link visually to the next pending step so momentum reads continuously.
5. **Pulse / Expand Confirmation (`Dgsuu7HOfMY`)**: Confirm success physically (subtle ring pulse / morph) instead of bare static `"Saved"` text alone.
6. **Hold to Confirm (`Dgz3A-WSu2P`)**: Fill progress smoothly during hold and rewind proportionally (`asymmetricRewind`) if released early.
7. **Swipe Actions (`DhB18uut7Kn`, `Dgz3A-WSu2P`)**: Reveal & stretch row actions progressively with pointer movement.
8. **Delete Collapse (`DhB18uut7Kn`)**: Removed rows fold cleanly while siblings close the vertical gap (`AnimatePresence mode="popLayout"`).
9. **Natural Empty State Handoff (`Dgz3A-WSu2P`)**: When the final active item finishes/leaves, transition the empty state smoothly into place.
10. **Drag Lift, Avatar Fan-Out, Carousel Depth, Text-to-Code Scramble, Elastic Overscroll / Rubber Banding, Toast Stack, Floating Context Toolbars (`DhB18uut7Kn`, `Dgz3A-WSu2P`)**.

---

## 4. Visual Craft, Dark Mode & Precision Checklist (`DhWp_ZzpoU6`, `Dgqq-6nhYlf`, `DgvHJZ9Budk`)

- **Dark Mode Depth (`DhWp_ZzpoU6`)**: Never pair pure `#000000` with `#FFFFFF` or drop dark shadows onto black. Use stepped charcoal/woodsmoke layers (`#0A0A0A` canvas → `#161616` elevated cards → `#1F1F1F` higher layers lighter, hairline `#262626` dividers) + soft off-white text (`#F5F5F5`).
- **Optical Precision (`DgvHJZ9Budk`, `Dgqq-6nhYlf`)**: Match inner corner radius cleanly (`innerRadius = max(0, outerRadius - padding)`), align by eye (`optical center`), enforce `tabular-nums`, control line length/widows, respect safe-area insets, and strip filler badges / redundant labels / random italicized words.
- **Anti-Slop Guardrail (`DcrqbqZRVvC`)**: Avoid purple-blue gradients, gradient hero text, emoji headings, unstyled default cards, decorative grain/glows, left colored accent stripes on cards, generic buzzwords, and space-grotesk + italic serif cliché templates.

---

## 5. Edge-Case & Resilience Testing Checklist (`DgL723KywMe`, `DgGxg_lyVjo`)

Every waiting/networked flow should handle and be verified against:
- Wi-Fi to mobile cellular (`3G` / slow data) drop & switch mid-request
- 30-second API latency, provider outage, empty/failed image loads, offline/airplane mode mid-action
- Double-tap submit / tap Sign Up twice (must lock on frame 1 against duplicates while preserving responsive button feedback)
- Browser/OS back button mid-flow, screen rotation, huge dynamic text sizes, RTL text, dark/light mode switches, timezone changes mid-session, expiring tokens mid-session, opening push notifications on deleted entities.

---

## 6. Ecosystem Tools & Inspiration References in Dataset (`DhEBguJAJxU`, `DgtKHfPgt0_`, `DePLcw_Dbwo`, `DdrK2xeJY15`, `Dgdlkdcz1UP`, `DgJncKIBPpN`, `DeO1JDpx2Lc`)

- **Animation engines & CSS/Motion skills**: Framer Motion (`motion`), GSAP, Lenis smooth scroll, Hairline (cursor-reactive lines), Emil Kowalski / Apple WWDC fluid-interface principles (`charles-ux-animation`).
- **Component & Craft Galleries (reference inspiration)**: 21st.dev, React Bits, Watermelon UI, Design Spells, Origin Kit, KawaiiText Animation, Motion Sites, Use And Modify (open-source typefaces), Superhero, React Three Fiber, LiquidGlass.js, Shader Gradient, Liquid Logo.
- **Quality Audits**: Hallmark, Impeccable (`impeccable`), Unslop (`charles-unslop`).
- *(Note: Kinetic strictly adheres to `AGENTS.md` §4 — flat Woodsmoke + Neon Emerald tokens, zero external runtime animation libraries unless explicitly authorized.)*

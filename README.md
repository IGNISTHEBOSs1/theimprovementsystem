# Kinetic

Personal goal and routine tracker built with React, TypeScript, Vite, Tailwind CSS, Capacitor (Android), and Supabase.

## Core Product Model

- **1 Primary Focus + up to 5 Supporting Routines** (`MAX_ACTIVE_QUESTS = 6`)
- **±10% Flex-Day Buffer**: 30-day free cycle (`3` flex days) and 60/90-day cycles (up to `9` flex days)
- **Zero streaks & zero RPG gamification**: progress is measured by cumulative days completed and projected finish date
- **Early Access (`BILLING_LIVE = false`)**: 14-day zero-card Pro preview with no Day-14 lockout while live billing is offline
- **Hybrid Storage**: unencrypted device cache (`localStorage` / `sessionStorage` / Capacitor `Preferences` + optional local-only IndexedDB profile photo copy) synced over HTTPS/TLS with Supabase (`ap-northeast-2`, owner-only RLS)

## Color System

Single source of truth: [`src/tokens/colors.ts`](src/tokens/colors.ts) and [`COLOR_TOKENS.md`](COLOR_TOKENS.md).

- Dark mode default: Woodsmoke `#0a0a0a` ground, `#161616` card, `#1f1f1f` elevated, `#262626` border, `#34D399` emerald accent
- Light mode: `#fafbfc` ground, `#ffffff` card, `#e5e6e7` border, `#047857` emerald ink / `#059669` fill

## Commands

```sh
npm install          # install dependencies
npm run dev          # start Vite dev server
npm run test         # run all test suites via vite-node
npm run build        # production web build
npm run cap:build    # build web bundle and sync Android project
npm run lint         # run ESLint
```

import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";
import { COLOR_PALETTE } from "./src/tokens/colors";

export default {
  future: {
    hoverOnlyWhenSupported: true,
  },
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'sans-serif'],
        display: ['Inter', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        // Canonical Mobile Typography Scale (AGENTS.md §6) — fluid rem/clamp with unitless line-heights
        'page-title': ['clamp(1.5rem, 1.32rem + 0.8vw, 1.75rem)', { lineHeight: '1.18', letterSpacing: '-0.02em' }],
        'impact-title': ['clamp(1.75rem, 1.45rem + 1.35vw, 2.125rem)', { lineHeight: '1.12', letterSpacing: '-0.025em' }],
        'centered-title': ['clamp(0.9375rem, 0.9rem + 0.2vw, 1.0625rem)', { lineHeight: '1.25', letterSpacing: '-0.015em' }],
        'primary-body': ['clamp(0.9375rem, 0.9rem + 0.15vw, 1rem)', { lineHeight: '1.5' }],
        'primary-desc': ['0.8125rem', { lineHeight: '1.45' }],
        'list-title': ['0.9375rem', { lineHeight: '1.35' }],
        'list-desc': ['0.78125rem', { lineHeight: '1.4' }],
        tertiary: ['0.75rem', { lineHeight: '1.35' }],
        floor: ['0.6875rem', { lineHeight: '1.2' }],
        cta: ['clamp(0.9375rem, 0.9rem + 0.15vw, 1rem)', { lineHeight: '1.25', letterSpacing: '-0.01em' }],
        'btn-sm': ['0.84375rem', { lineHeight: '1.25', letterSpacing: '-0.005em' }],
        // Backwards-compatible aliases aligned to Section 6
        label: ['0.75rem', { lineHeight: '1.35' }],
        body: ['0.9375rem', { lineHeight: '1.5' }],
        title: ['clamp(1.5rem, 1.32rem + 0.8vw, 1.75rem)', { lineHeight: '1.18', letterSpacing: '-0.02em' }],
        hero: ['clamp(1.75rem, 1.45rem + 1.35vw, 2.125rem)', { lineHeight: '1.12', letterSpacing: '-0.025em' }],
      },
      transitionTimingFunction: {
        productive: 'cubic-bezier(0.2, 0, 0, 1)',
        expressive: 'cubic-bezier(0.16, 1, 0.3, 1)',
        smooth: 'cubic-bezier(0.65, 0, 0.35, 1)',
        sheetIn: 'cubic-bezier(0.32, 0.72, 0, 1)',
        sheetOut: 'cubic-bezier(0.55, 0, 1, 0.45)',
      },
      colors: {
        woodsmoke: COLOR_PALETTE.woodsmoke,
        accentColor: {
          DEFAULT: COLOR_PALETTE.accent.DEFAULT,
          hover: COLOR_PALETTE.accent.hover,
          ink: COLOR_PALETTE.accent.DEFAULT,
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          hover: "hsl(var(--kinetic-cobalt-hover))",
          foreground: "hsl(var(--primary-foreground))",
          glow: "hsl(var(--primary-glow))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
          glow: "hsl(var(--secondary-glow))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
        },
        kinetic: {
          DEFAULT: "hsl(var(--kinetic-emerald))",
          ink: "hsl(var(--kinetic-emerald-ink))",
        },
        cobalt: {
          DEFAULT: "hsl(var(--kinetic-cobalt))",
          hover: "hsl(var(--kinetic-cobalt-hover))",
          ink: "hsl(var(--kinetic-cobalt-ink))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
          glow: "hsl(var(--accent-glow))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
          elevated: "hsl(var(--card-elevated))",
        },
        glass: {
          DEFAULT: "hsl(var(--glass))",
          border: "hsl(var(--glass-border))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
      },
      spacing: {
        page: "var(--spacing-page)",
        card: "var(--spacing-card)",
        section: "var(--spacing-section)",
      },
      borderRadius: {
        control: "12px",
        card: "20px",
        lg: "12px",
        md: "12px",
        sm: "12px",
      },
      boxShadow: {
        "2xs": "none",
        xs: "none",
        sm: "none",
        DEFAULT: "none",
        md: "none",
        lg: "none",
        xl: "none",
        "2xl": "none",
        card: "var(--shadow-card)",
        elevated: "var(--shadow-elevated)",
        primary: "var(--shadow-primary)",
        "tactile-sm": "var(--shadow-tactile-sm)",
        "tactile-md": "var(--shadow-tactile-md)",
        "tactile-lg": "var(--shadow-tactile-lg)",
        "tactile-selected": "var(--shadow-tactile-selected)",
        "tactile-track": "var(--shadow-tactile-track)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "fade-in": {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in-up": {
          "0%": { opacity: "0", transform: "translateY(20px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "scale-in": {
          "0%": { opacity: "0", transform: "scale(0.95)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        "glow-pulse": {
          "0%, 100%": { boxShadow: "0 0 20px hsl(var(--primary) / 0.3)" },
          "50%": { boxShadow: "0 0 40px hsl(var(--primary) / 0.6)" },
        },
        "float": {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-10px)" },
        },
        "spin-slow": {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
        "shimmer": {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(100%)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in": "fade-in 0.3s ease-out",
        "fade-in-up": "fade-in-up 0.5s ease-out",
        "scale-in": "scale-in 0.2s ease-out",
        "glow-pulse": "glow-pulse 2s ease-in-out infinite",
        "float": "float 3s ease-in-out infinite",
        "spin-slow": "spin-slow 20s linear infinite",
        "shimmer": "shimmer 2s ease-in-out infinite",
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic': 'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
        'grid-pattern': 'linear-gradient(hsl(var(--border)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--border)) 1px, transparent 1px)',
      },
    },
  },
  plugins: [tailwindcssAnimate],
} satisfies Config;

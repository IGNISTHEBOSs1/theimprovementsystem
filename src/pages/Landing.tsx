import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion, AnimatePresence, useScroll, useTransform } from 'framer-motion';
import {
  Target,
  ArrowRight,
  Activity,
  CalendarOff,
  Check,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  MousePointer,
  Layers,
  Compass,
  Sun,
  Moon,
  ShieldCheck,
  Zap,
  TrendingUp,
  XCircle,
  CheckCircle2,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SystemLogo } from '@/components/branding/Logo';
import ComparisonTable from '@/components/ui/comparison-table';
import { Magnetic } from '@/components/ui/magnetic';
import { useThemeContext } from '@/providers/ThemeProvider';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import {
  BILLING_LIVE,
  FREE_FLEX_DAYS,
  FREE_HORIZON_DAYS,
  PRO_FLEX_DAYS,
  PRO_HORIZON_DAYS,
  REVERSE_TRIAL_DAYS,
  getPricingByCountry,
} from '@/services/monetizationService';
import { resolveTimezoneLocation } from '@/lib/timezoneLookup';
import {
  MysteriousClipReveal,
  AtmosphericLift,
  TelemetryStaggerContainer,
  TelemetryStaggerItem,
} from '@/components/motion';
import { ACCENT, WOODSMOKE, hexToRgba } from '@/tokens/colors';
import { cn } from '@/lib/utils';

// -- MONOCHROMATIC KINETIC MOTION BACKGROUND (VIVID, VISIBLE & VIEWED THROUGH GLASS) --
function MonochromaticMeshBackground() {
  const shouldReduceMotion = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mousePosRef = useRef({ x: 0.5, y: 0.5 });
  const { resolvedMode } = useThemeContext();

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      mousePosRef.current.x = e.clientX / window.innerWidth;
      mousePosRef.current.y = e.clientY / window.innerHeight;
    };
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  useEffect(() => {
    if (shouldReduceMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = window.innerWidth;
    let height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    const handleResize = () => {
      if (!canvas) return;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.scale(dpr, dpr);
    };
    window.addEventListener('resize', handleResize);

    const isDark = resolvedMode === 'dark';

    // 5 Full-viewport harmonic trajectory waves (90% Woodsmoke + 10% Neon Emerald lead trajectory)
    const accentWaveHex = isDark ? ACCENT.DEFAULT : ACCENT.fillLight;
    const waveLines = isDark
      ? [
          { amp: 36, freq: 0.0011, speed: 0.65, color: hexToRgba(WOODSMOKE['50'], 0.14), yOffset: height * 0.22, lineWidth: 1.6, isAccent: false },
          { amp: 48, freq: 0.0009, speed: 0.50, color: hexToRgba(accentWaveHex, 0.22), yOffset: height * 0.40, lineWidth: 2.0, isAccent: true },
          { amp: 32, freq: 0.0013, speed: 0.75, color: hexToRgba(WOODSMOKE['200'], 0.13), yOffset: height * 0.58, lineWidth: 1.5, isAccent: false },
          { amp: 42, freq: 0.0010, speed: 0.45, color: hexToRgba(WOODSMOKE['300'], 0.11), yOffset: height * 0.74, lineWidth: 1.4, isAccent: false },
          { amp: 50, freq: 0.0007, speed: 0.35, color: hexToRgba(WOODSMOKE['400'], 0.09), yOffset: height * 0.89, lineWidth: 1.2, isAccent: false },
        ]
      : [
          { amp: 36, freq: 0.0011, speed: 0.65, color: hexToRgba(WOODSMOKE['900'], 0.12), yOffset: height * 0.22, lineWidth: 1.6, isAccent: false },
          { amp: 48, freq: 0.0009, speed: 0.50, color: hexToRgba(accentWaveHex, 0.22), yOffset: height * 0.40, lineWidth: 2.0, isAccent: true },
          { amp: 32, freq: 0.0013, speed: 0.75, color: hexToRgba(WOODSMOKE['800'], 0.11), yOffset: height * 0.58, lineWidth: 1.5, isAccent: false },
          { amp: 42, freq: 0.0010, speed: 0.45, color: hexToRgba(WOODSMOKE['700'], 0.09), yOffset: height * 0.74, lineWidth: 1.4, isAccent: false },
          { amp: 50, freq: 0.0007, speed: 0.35, color: hexToRgba(WOODSMOKE['600'], 0.08), yOffset: height * 0.89, lineWidth: 1.2, isAccent: false },
        ];

    // 24 Traveling trajectory data beacons along wave contours with comet trails
    const particles = Array.from({ length: 24 }, (_, i) => ({
      x: (i / 24) * width,
      waveIndex: i % 5,
      speed: 0.35 + (i % 4) * 0.20,
      radius: i % 3 === 0 ? 3.0 : i % 2 === 0 ? 2.4 : 1.8,
      history: [] as { x: number; y: number }[],
    }));

    let time = 0;
    const render = () => {
      time += 0.005;
      ctx.clearRect(0, 0, width, height);

      const mx = mousePosRef.current.x;
      const my = mousePosRef.current.y;

      waveLines.forEach((wave) => {
        ctx.beginPath();
        ctx.strokeStyle = wave.color;
        ctx.lineWidth = wave.lineWidth;
        for (let x = 0; x <= width; x += 6) {
          const mouseDist = Math.hypot(x / width - mx, wave.yOffset / height - my);
          const mouseInfluence = Math.max(0, 1 - mouseDist * 2.2) * 22;
          const y =
            wave.yOffset +
            Math.sin(x * wave.freq + time * wave.speed) * wave.amp +
            Math.cos(x * wave.freq * 0.5 + time * 0.5) * 10 +
            mouseInfluence;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });

      particles.forEach((p) => {
        p.x = (p.x + p.speed) % width;
        const wave = waveLines[p.waveIndex];
        const mouseDist = Math.hypot(p.x / width - mx, wave.yOffset / height - my);
        const mouseInfluence = Math.max(0, 1 - mouseDist * 2.2) * 22;
        const y =
          wave.yOffset +
          Math.sin(p.x * wave.freq + time * wave.speed) * wave.amp +
          Math.cos(p.x * wave.freq * 0.5 + time * 0.5) * 10 +
          mouseInfluence;

        p.history.push({ x: p.x, y });
        if (p.history.length > 5) p.history.shift();

        if (p.history.length > 1) {
          ctx.beginPath();
          ctx.moveTo(p.history[0].x, p.history[0].y);
          for (let h = 1; h < p.history.length; h++) {
            ctx.lineTo(p.history[h].x, p.history[h].y);
          }
          ctx.strokeStyle = wave.isAccent
            ? hexToRgba(accentWaveHex, 0.36)
            : isDark ? hexToRgba(WOODSMOKE['50'], 0.24) : hexToRgba(WOODSMOKE['900'], 0.18);
          ctx.lineWidth = p.radius * 0.9;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(p.x, y, p.radius * 2.8, 0, Math.PI * 2);
        ctx.fillStyle = wave.isAccent
          ? hexToRgba(accentWaveHex, 0.22)
          : isDark ? hexToRgba(WOODSMOKE['50'], 0.15) : hexToRgba(WOODSMOKE['900'], 0.12);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(p.x, y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = wave.isAccent
          ? hexToRgba(accentWaveHex, 0.92)
          : isDark ? hexToRgba(WOODSMOKE['50'], 0.88) : hexToRgba(WOODSMOKE['900'], 0.80);
        ctx.fill();
      });

      animationFrameId = requestAnimationFrame(render);
    };

    render();
    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, [shouldReduceMotion, resolvedMode]);

  const { scrollYProgress } = useScroll();
  const orb1Y = useTransform(scrollYProgress, [0, 1], [-20, 80]);
  const orb2Y = useTransform(scrollYProgress, [0, 1], [0, -100]);
  const orb3Y = useTransform(scrollYProgress, [0, 1], [0, 60]);

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
      {/* Subtle Trajectory Coordinate Grid (softened so text stays clear of rigid grid rules) */}
      <div
        className="absolute inset-0 opacity-[0.045] dark:opacity-[0.06] text-foreground transition-opacity"
        style={{
          backgroundImage: `linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)`,
          backgroundSize: '48px 48px',
          maskImage: 'radial-gradient(ellipse 68% 54% at 50% 24%, black 20%, transparent 90%)',
          WebkitMaskImage: 'radial-gradient(ellipse 68% 54% at 50% 24%, black 20%, transparent 90%)',
        }}
      />

      {/* Kinetic Monochromatic Wave Canvas */}
      {!shouldReduceMotion && (
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full opacity-100" />
      )}

      {/* Ambient Volumetric Diffusions */}
      <motion.div style={{ y: orb1Y }} className="absolute -top-32 -left-24 w-[540px] h-[540px] rounded-full bg-foreground/[0.06] dark:bg-foreground/[0.06] blur-[140px] pointer-events-none" />
      <motion.div style={{ y: orb2Y }} className="absolute top-1/2 -right-32 w-[500px] h-[500px] rounded-full bg-muted-foreground/[0.08] dark:bg-muted/30 blur-[150px] pointer-events-none" />
      <motion.div style={{ y: orb3Y }} className="absolute -bottom-32 left-1/3 w-[480px] h-[480px] rounded-full bg-foreground/[0.05] dark:bg-foreground/[0.05] blur-[140px] pointer-events-none" />
    </div>
  );
}

// -- UNIQUE FUN TACTILE THEME TOGGLE (NEOSKEUOMORPHIC ANALOG INSTRUMENT SWITCH) --
function TactileThemeToggle() {
  const { resolvedMode, setMode } = useThemeContext();
  const { playTap } = useSoundEffects();
  const isDark = resolvedMode === 'dark';

  const handleToggle = () => {
    playTap();
    setMode(isDark ? 'light' : 'dark');
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
      onClick={handleToggle}
      className={cn(
        "relative isolate flex items-center h-8 sm:h-9 w-[88px] sm:w-[96px] p-1 rounded-full cursor-pointer select-none whitespace-nowrap transition-[border-color,background-color,transform] duration-200 before:content-[''] before:absolute before:-inset-y-1.5 before:inset-x-0",
        "border border-border dark:border-foreground/15",
        "bg-muted/95 dark:bg-card/95",
        "shadow-card",
        "hover:border-foreground/40 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        isDark ? "justify-end" : "justify-start"
      )}
    >
      {/* Background mechanical track indicator (single active label, zero overlap) */}
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none select-none absolute top-1/2 -translate-y-1/2 text-floor font-mono font-semibold tracking-normal text-muted-foreground transition-opacity duration-200",
          isDark ? "left-2.5" : "right-2.5"
        )}
      >
        {isDark ? "DARK" : "LIGHT"}
      </span>

      {/* Kinetic Knob with spring physics & celestial core */}
      <motion.div
        layout
        transition={{ type: 'spring', stiffness: 420, damping: 26 }}
        className={cn(
          "size-6 sm:size-7 rounded-full flex items-center justify-center relative isolate z-10",
          "bg-background dark:bg-muted text-foreground",
          "border border-border shadow-elevated"
        )}
      >
        <AnimatePresence mode="wait" initial={false}>
          {isDark ? (
            <motion.div
              key="moon"
              initial={{ rotate: -90, scale: 0.5, opacity: 0 }}
              animate={{ rotate: 0, scale: 1, opacity: 1 }}
              exit={{ rotate: 90, scale: 0.5, opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="relative flex items-center justify-center"
            >
              <Moon className="size-3.5 sm:size-4 fill-foreground text-foreground" />
            </motion.div>
          ) : (
            <motion.div
              key="sun"
              initial={{ rotate: 90, scale: 0.5, opacity: 0 }}
              animate={{ rotate: 0, scale: 1, opacity: 1 }}
              exit={{ rotate: -90, scale: 0.5, opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="relative flex items-center justify-center"
            >
              <Sun className="size-3.5 sm:size-4 text-foreground stroke-[2.4]" />
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}
                className="absolute inset-0 size-3.5 sm:size-4 border border-foreground/20 rounded-full border-dashed pointer-events-none"
              />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </button>
  );
}

const LANDING_SCENARIOS = [
  {
    id: '5k',
    chip: 'Run a 5K',
    goalTitle: 'Run a 5K in 90 Days',
    focusTitle: 'Run 25 minutes after work',
    routine1: '10-minute warm-up & stretch',
    routine1Duration: '10 min',
    routine2: 'Set running shoes by the door',
    routine2Duration: '2 min',
  },
  {
    id: 'ship',
    chip: 'Ship a project',
    goalTitle: 'Ship MVP in 90 Days',
    focusTitle: 'Finish core checkout screen',
    routine1: '30-min clean code & bug pass',
    routine1Duration: '30 min',
    routine2: 'Write tomorrow’s first step',
    routine2Duration: '3 min',
  },
  {
    id: 'exam',
    chip: 'Pass an exam',
    goalTitle: 'Pass Board Exam in 90 Days',
    focusTitle: 'Solve 40 timed practice questions',
    routine1: 'Review yesterday’s missed notes',
    routine1Duration: '15 min',
    routine2: 'Clear desk & silence phone',
    routine2Duration: '2 min',
  },
] as const;

// -- THE THREE DIFFERENTIATORS (FRONT-LOADED, BOLDED NUMBERS) --
const principles = [
  {
    step: '01',
    title: '1 main focus each day',
    what: (
      <>
        Pick the <strong className="font-semibold text-foreground tabular-nums">1</strong> task that moves your{' '}
        <strong className="font-semibold text-foreground tabular-nums">30-</strong> or{' '}
        <strong className="font-semibold text-foreground tabular-nums">90-day</strong> goal before small errands steal your day.
      </>
    ),
    why: (
      <>
        <strong className="font-semibold text-foreground tabular-nums">1</strong> milestone finished beats{' '}
        <strong className="font-semibold text-foreground tabular-nums">15</strong> tiny boxes ticked out of guilt.
      </>
    ),
    rule: '1 Focus Cap',
    icon: Target,
  },
  {
    step: '02',
    title: 'Up to 5 daily routines',
    what: (
      <>
        Pair your focus with <strong className="font-semibold text-foreground tabular-nums">up to 5</strong> simple habits—never a{' '}
        <strong className="font-semibold text-foreground tabular-nums">20-item</strong> list that breaks by Week{' '}
        <strong className="font-semibold text-foreground tabular-nums">2</strong>.
      </>
    ),
    why: (
      <>
        Log in under <strong className="font-semibold text-foreground tabular-nums">2s</strong> with a{' '}
        <strong className="font-semibold text-foreground tabular-nums">5s</strong> undo or Android home widgets.
      </>
    ),
    rule: 'Max 5 Routines',
    icon: Layers,
  },
  {
    step: '03',
    title: '±10% built-in flex days',
    what: (
      <>
        Keep <strong className="font-semibold text-foreground tabular-nums">3</strong> flex days per{' '}
        <strong className="font-semibold text-foreground tabular-nums">30d</strong> goal (
        <strong className="font-semibold text-foreground tabular-nums">9</strong> per{' '}
        <strong className="font-semibold text-foreground tabular-nums">90d</strong>) for sick days and travel.
      </>
    ),
    why: (
      <>
        Pause any routine anytime—<strong className="font-semibold text-foreground tabular-nums">0</strong> streak resets,{' '}
        <strong className="font-semibold text-foreground tabular-nums">0</strong> lost history.
      </>
    ),
    rule: '±10% Flex Buffer',
    icon: Compass,
  },
];

// -- 4-STAGE WORKFLOW CONSOLE --
function PinAndTransformWorkflow() {
  const shouldReduceMotion = useReducedMotion();
  const sectionRef = useRef<HTMLElement | null>(null);

  const [activeStep, setActiveStep] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [isInView, setIsInView] = useState<boolean>(false);
  const [stepProgress, setStepProgress] = useState<number>(0);

  const steps = [
    {
      num: '01',
      title: 'Pick 1 goal (30 or 90 days)',
      tag: '30 OR 90 DAYS',
      desc: (
        <>
          Set <strong className="font-semibold text-foreground tabular-nums">1</strong> finish-dated goal in{' '}
          <strong className="font-semibold text-foreground tabular-nums">3</strong> steps instead of juggling{' '}
          <strong className="font-semibold text-foreground tabular-nums">10</strong> vague resolutions.
        </>
      ),
      metric: 'Clear start & target finish date',
      badge: 'Goal Set',
      icon: Target,
    },
    {
      num: '02',
      title: 'Slide 1 daily focus done',
      tag: 'ONE KEY ACTION',
      desc: (
        <>
          Finish today&apos;s key action and slide to log. Wrong tap?{' '}
          <strong className="font-semibold text-foreground tabular-nums">5s</strong> undo restores it.
        </>
      ),
      metric: 'Updates your projected finish date',
      badge: 'Moves the Needle',
      icon: Zap,
    },
    {
      num: '03',
      title: 'Log in 2s with widgets',
      tag: 'LOW FRICTION DAILY',
      desc: (
        <>
          Check off <strong className="font-semibold text-foreground tabular-nums">1</strong> focus +{' '}
          <strong className="font-semibold text-foreground tabular-nums">up to 5</strong> routines offline, in-app, or on Android widgets.
        </>
      ),
      metric: 'Steady days without checklist bloat',
      badge: 'Zero Chore',
      icon: Layers,
    },
    {
      num: '04',
      title: 'Absorb misses with ±10% flex',
      tag: '±10% BUFFER + GUIDE',
      desc: (
        <>
          Missed days draw down flex without resetting. Guide spots weak weekdays and shifts them in{' '}
          <strong className="font-semibold text-foreground tabular-nums">1</strong> tap.
        </>
      ),
      metric: 'Target finish date stays protected',
      badge: 'No Reset to Zero',
      icon: ShieldCheck,
    },
  ];

  // InView Observer: only run cadence playback when visible
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || !('IntersectionObserver' in window)) {
      setIsInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => setIsInView(e.isIntersecting));
      },
      { threshold: 0.15 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Cadence progress ticker: auto-advances every 4.5s with a smooth progress bar
  useEffect(() => {
    if (!isPlaying || isHovered || !isInView || shouldReduceMotion) return;

    const duration = 4500;
    const tick = 60;
    const increment = (tick / duration) * 100;

    const interval = setInterval(() => {
      setStepProgress((prev) => {
        if (prev >= 100) {
          setActiveStep((curr) => (curr + 1) % steps.length);
          return 0;
        }
        return prev + increment;
      });
    }, tick);

    return () => clearInterval(interval);
  }, [isPlaying, isHovered, isInView, shouldReduceMotion, steps.length]);

  const selectStep = (idx: number) => {
    setActiveStep(idx);
    setStepProgress(0);
  };

  const handlePrev = () => {
    setActiveStep((curr) => (curr - 1 + steps.length) % steps.length);
    setStepProgress(0);
  };

  const handleNext = () => {
    setActiveStep((curr) => (curr + 1) % steps.length);
    setStepProgress(0);
  };

  return (
    <section ref={sectionRef} id="system-in-practice" className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 md:px-8 py-12 sm:py-20 md:py-24">
      <div className="text-left max-w-2xl mb-10 sm:mb-14">
        <MysteriousClipReveal direction="horizontal" duration={0.8} showLaserGlint={true}>
          <h2 className="font-display font-bold text-2xl sm:text-4xl text-foreground tracking-tight text-left">
            Day 1 to finish date in 4 steps
          </h2>
        </MysteriousClipReveal>

        <AtmosphericLift yOffset={14} delay={0.15}>
          <p className="text-[13px] sm:text-sm text-muted-foreground mt-2 leading-snug text-left">
            Lock <strong className="font-semibold text-foreground tabular-nums">1</strong> focus,{' '}
            <strong className="font-semibold text-foreground tabular-nums">up to 5</strong> routines, and{' '}
            <strong className="font-semibold text-foreground tabular-nums">±10%</strong> flex across{' '}
            <strong className="font-semibold text-foreground tabular-nums">30–90</strong> days.
          </p>
        </AtmosphericLift>
      </div>

      {/* Main Interactive Stage Console (Zero Empty Void, True Flow Layout) */}
      <div
        className="w-full grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8 items-stretch isolate"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {/* Left Column: Pinned Living HUD Console Display */}
        <div className="md:col-span-7 flex flex-col">
          <div className="h-full relative isolate rounded-[20px] border border-foreground/15 dark:border-foreground/10 bg-card/85 backdrop-blur-xl shadow-elevated p-5 sm:p-6 overflow-hidden kinetic-specular-box flex flex-col justify-between">
            <div>
              {/* Console HUD Bar */}
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-foreground/10 text-xs font-mono tabular-nums">
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-foreground" />
                  <span className="font-bold text-foreground tracking-wide">
                    STEP {steps[activeStep].num} · {steps[activeStep].tag}
                  </span>
                </div>
                <div className="px-2.5 py-0.5 rounded-full bg-muted border border-border text-[12px] text-foreground font-semibold whitespace-nowrap">
                  {steps[activeStep].badge}
                </div>
              </div>

              {/* Animated Graphic Display: Dynamically updates with activeStep */}
              <div className="relative h-64 sm:h-72 w-full rounded-xl bg-background/80 border border-foreground/10 p-4 flex flex-col justify-between overflow-hidden shadow-inner">
                {/* Background grid lines */}
                <div
                  className="absolute inset-0 opacity-[0.08] pointer-events-none"
                  style={{
                    backgroundImage: `linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)`,
                    backgroundSize: '24px 24px',
                  }}
                />

                {/* Dynamic SVG Visuals for each Step */}
                <svg
                  width={400}
                  height={160}
                  className="w-full h-44 sm:h-48 relative z-10 text-foreground aspect-[400/160]"
                  viewBox="0 0 400 160"
                  preserveAspectRatio="xMidYMid meet"
                >
                  <defs>
                    <linearGradient id="pinBufferGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="currentColor" stopOpacity={0.08} />
                      <stop offset="100%" stopColor="currentColor" stopOpacity={0.22} />
                    </linearGradient>
                  </defs>

                  {/* Baseline Grid Guides */}
                  <line x1="20" y1="130" x2="380" y2="130" stroke="currentColor" strokeOpacity="0.1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
                  <line x1="20" y1="40" x2="380" y2="40" stroke="currentColor" strokeOpacity="0.15" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />

                  {/* Step 0: Initializing Horizon */}
                  {activeStep === 0 && (
                    <g className="transition-opacity duration-300">
                      <line x1="30" y1="120" x2="370" y2="45" stroke="hsl(var(--primary))" strokeWidth="2.5" strokeDasharray="6 6" strokeOpacity="0.6" vectorEffect="non-scaling-stroke" />
                      <circle cx="30" cy="120" r="5" fill="currentColor" />
                      <circle cx="370" cy="45" r="5.5" fill="hsl(var(--primary))" />
                      <text x="40" y="125" fill="currentColor" fontSize="10" fontFamily="monospace">DAY 1 (START)</text>
                      <text x="275" y="38" fill="hsl(var(--primary))" fontSize="10" fontWeight="bold" fontFamily="monospace">DAY 90 GOAL</text>
                    </g>
                  )}

                  {/* Step 1: Daily Focus */}
                  {activeStep === 1 && (
                    <g className="transition-opacity duration-300">
                      <path d="M 30,120 Q 180,95 240,65" fill="none" stroke="hsl(var(--primary))" strokeWidth="3.5" vectorEffect="non-scaling-stroke" />
                      <circle cx="240" cy="65" r="6" fill="hsl(var(--primary))" />
                      <line x1="240" y1="65" x2="370" y2="35" stroke="hsl(var(--primary))" strokeWidth="2" strokeDasharray="4 4" strokeOpacity="0.55" vectorEffect="non-scaling-stroke" />
                      <text x="175" y="55" fill="hsl(var(--primary))" fontSize="11" fontWeight="bold" fontFamily="monospace">TODAY&apos;S FOCUS DONE</text>
                    </g>
                  )}

                  {/* Step 2: Supporting Routines */}
                  {activeStep === 2 && (
                    <g className="transition-opacity duration-300">
                      <path d="M 30,120 C 130,110 200,60 370,22" fill="none" stroke="hsl(var(--primary))" strokeWidth="3.5" vectorEffect="non-scaling-stroke" />
                      <circle cx="370" cy="22" r="6" fill="hsl(var(--primary))" />
                      <text x="225" y="20" fill="hsl(var(--primary))" fontSize="11" fontWeight="bold" fontFamily="monospace">STEADY PACE HELD</text>
                    </g>
                  )}

                  {/* Step 3: Flex Budget Absorbs Miss */}
                  {activeStep === 3 && (
                    <g className="transition-opacity duration-300">
                      {/* Buffer Cone Polygon */}
                      <path d="M 180,68 C 240,60 320,30 380,24 L 380,54 C 320,50 240,78 180,82 Z" fill="hsl(var(--primary))" fillOpacity="0.16" />
                      <path d="M 180,68 C 240,60 320,30 380,24" fill="none" stroke="hsl(var(--primary))" strokeWidth="1.2" strokeDasharray="3 3" strokeOpacity="0.55" vectorEffect="non-scaling-stroke" />
                      <path d="M 180,82 C 240,78 320,50 380,54" fill="none" stroke="hsl(var(--primary))" strokeWidth="1.2" strokeDasharray="3 3" strokeOpacity="0.55" vectorEffect="non-scaling-stroke" />

                      {/* Trajectory with temporary dip cushioned inside flex zone */}
                      <path d="M 30,120 C 120,110 180,72 230,76 C 280,80 320,40 375,34" fill="none" stroke="hsl(var(--primary))" strokeWidth="3.5" vectorEffect="non-scaling-stroke" />

                      {/* Flex marker */}
                      <circle cx="230" cy="76" r="4.5" fill="hsl(var(--background))" stroke="hsl(var(--destructive))" strokeWidth="2.2" vectorEffect="non-scaling-stroke" />
                      <text x="195" y="98" fill="hsl(var(--destructive))" fontSize="10" fontWeight="bold" fontFamily="monospace">1 FLEX DAY USED</text>
                      <text x="255" y="28" fill="hsl(var(--primary))" fontSize="10" fontWeight="bold" fontFamily="monospace">FINISH DATE HOLDS</text>
                    </g>
                  )}
                </svg>

                {/* Bottom Console Summary Readout */}
                <div className="flex items-center justify-between pt-2 border-t border-border/60 text-[12px] font-mono tabular-nums">
                  <span className="text-muted-foreground">RESULT:</span>
                  <span className="text-foreground font-bold">{steps[activeStep].metric}</span>
                </div>
              </div>

              {/* Subtext description below graphic */}
              <div className="mt-3 p-3 rounded-[12px] bg-muted/40 border border-foreground/10 flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
                <span className="text-muted-foreground truncate">
                  {activeStep === 3
                    ? 'Streak apps: Back to 0 | Kinetic: Flex day absorbs the miss'
                    : 'Day 1 → Day 90 · 1 Focus + up to 5 Routines'}
                </span>
                <span className="text-foreground font-semibold shrink-0 whitespace-nowrap">
                  STEP {activeStep + 1} OF 4
                </span>
              </div>
            </div>

            {/* Interactive Cadence Controls & Progress Line */}
            <div className="mt-4 pt-3 border-t border-foreground/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Previous Stage"
                  data-cuelume-press="press"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[12px] border border-border bg-card/60 hover:bg-card text-foreground transition-[transform,background-color] active:scale-95 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPlaying(!isPlaying)}
                  aria-label={isPlaying ? 'Pause Cadence' : 'Play Cadence'}
                  data-cuelume-press="press"
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-[12px] border border-border bg-card/60 hover:bg-card text-xs font-mono text-foreground transition-[transform,background-color] active:scale-95 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="size-3.5" />
                      <span>PAUSE</span>
                    </>
                  ) : (
                    <>
                      <Play className="size-3.5" />
                      <span>PLAY</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Next Stage"
                  data-cuelume-press="press"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[12px] border border-border bg-card/60 hover:bg-card text-foreground transition-[transform,background-color] active:scale-95 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>

              {/* Step dots & active progress indicator */}
              <div className="flex items-center gap-1.5">
                {steps.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => selectStep(i)}
                    aria-label={`Jump to stage ${i + 1}`}
                    className={cn(
                      "h-1.5 rounded-full transition-[width,background-color] duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                      i === activeStep ? "w-6 bg-foreground" : "w-2 bg-muted hover:bg-muted-foreground/50"
                    )}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Interactive 4-Stage Selection Stream */}
        <div className="md:col-span-5 flex flex-col justify-between space-y-3 sm:space-y-3.5">
          {steps.map((s, idx) => {
            const isActive = activeStep === idx;
            const Icon = s.icon;

            return (
              <div
                key={s.num}
                role="button"
                tabIndex={0}
                aria-pressed={isActive}
                onClick={() => selectStep(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    selectStep(idx);
                  }
                }}
                data-cuelume-press="press"
                data-cuelume-hover="tick"
                className={cn(
                  "relative isolate p-4 rounded-[12px] border transition-[transform,opacity,background-color,border-color] duration-300 cursor-pointer overflow-hidden kinetic-specular-box focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isActive
                    ? "bg-card/95 border-foreground/30 dark:border-foreground/25 shadow-elevated scale-[1.01] opacity-100 ring-1 ring-foreground/20"
                    : "bg-card/45 border-border/60 opacity-65 hover:opacity-90 hover:bg-card/65 hover:border-foreground/20 scale-[0.99]"
                )}
              >
                {/* Active Step Cadence Progress Bar */}
                {isActive && isPlaying && !isHovered && (
                  <div
                    className="absolute bottom-0 inset-x-0 h-0.5 bg-primary origin-left transition-transform duration-150"
                    style={{ transform: `scaleX(${Math.max(0, Math.min(1, stepProgress / 100))})` }}
                  />
                )}

                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={cn(
                        "size-6 sm:size-7 rounded-md flex items-center justify-center text-xs font-mono font-bold tabular-nums transition-colors",
                        isActive ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                      )}
                    >
                      {s.num}
                    </div>
                    <h3
                      className={cn(
                        "font-display font-bold text-sm sm:text-base transition-colors",
                        isActive ? "text-foreground" : "text-muted-foreground"
                      )}
                    >
                      {s.title}
                    </h3>
                  </div>
                  <Icon
                    className={cn(
                      "size-4 transition-colors",
                      isActive ? "text-foreground" : "text-muted-foreground"
                    )}
                  />
                </div>
                <p className="text-[13px] text-muted-foreground leading-relaxed line-clamp-2 pl-8 sm:pl-9">
                  {s.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const MOBILE_SCENARIO_CHIPS: Record<(typeof LANDING_SCENARIOS)[number]['id'], string> = {
  '5k': '5K Run',
  ship: 'Project',
  exam: 'Exam',
};

const HERO_28DAY_LEVELS = [
  1, 2, 4, 3, 2, 4, 3,
  2, 4, 0, 3, 4, 2, 3,
  4, 3, 2, 4, 3, 1, 4,
  3, 4, 2, 4, 3, 4, 4,
] as const;

function HeroTelemetrySignature({
  goalTitle,
  flexLeft,
  completedCount,
  missedDay,
}: {
  goalTitle: string;
  flexLeft: number;
  completedCount: number;
  missedDay: boolean;
}) {
  // Mirrors DashboardHeroCard's radial dial geometry (days completed vs. remaining)
  const cx = 140;
  const cy = 114;
  const radius = 92;
  const startDeg = 148;
  const endDeg = 392;
  const spanDeg = endDeg - startDeg;
  const progressFraction = (42 + (completedCount > 0 ? 1 : 0)) / PRO_HORIZON_DAYS;
  const activeDeg = startDeg + spanDeg * progressFraction;

  const polar = (angleDeg: number, r = radius) => {
    const rad = (angleDeg * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };
  const arc = (a0: number, a1: number) => {
    const p0 = polar(a0);
    const p1 = polar(a1);
    const largeArc = a1 - a0 > 180 ? 1 : 0;
    return `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} A ${radius} ${radius} 0 ${largeArc} 1 ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  };
  const pointer = polar(activeDeg);

  return (
    <div
      className="rounded-[20px] border border-foreground/15 dark:border-border bg-card/85 backdrop-blur-xl p-5 shadow-elevated kinetic-specular-box"
      aria-label={`Live Kinetic telemetry preview for ${goalTitle}`}
    >
      {/* Dial Header */}
      <div className="flex items-center justify-between gap-2 text-[12px] font-mono tabular-nums">
        <span className="font-semibold text-foreground truncate">{goalTitle}</span>
        <span className="inline-flex items-center gap-1.5 text-primary font-bold shrink-0">
          <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
          {flexLeft}/{PRO_FLEX_DAYS} flex
        </span>
      </div>

      {/* Graduated Radial Goal Dial */}
      <div className="mt-2">
        <svg viewBox="24 10 232 156" className="w-full h-auto block max-h-[168px] mx-auto overflow-visible" aria-hidden="true">
          {Array.from({ length: 25 }).map((_, idx) => {
            const frac = idx / 24;
            const deg = startDeg + spanDeg * frac;
            const isMajor = idx % 6 === 0;
            const inner = polar(deg, radius + (isMajor ? 8 : 10));
            const outer = polar(deg, radius + 14);
            const isLit = deg <= activeDeg;
            return (
              <line
                key={idx}
                x1={inner.x}
                y1={inner.y}
                x2={outer.x}
                y2={outer.y}
                stroke={isLit ? 'hsl(var(--primary))' : 'currentColor'}
                strokeOpacity={isLit ? 0.85 : 0.18}
                strokeWidth={isMajor ? 1.8 : 1.1}
                strokeLinecap="round"
              />
            );
          })}

          {/* Track + Emerald Progress Arc */}
          <path
            d={arc(startDeg, endDeg)}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.14}
            strokeWidth={7}
            strokeLinecap="round"
          />
          <path
            d={arc(startDeg, activeDeg)}
            fill="none"
            stroke="hsl(var(--primary))"
            strokeWidth={7}
            strokeLinecap="round"
          />
          <circle
            cx={pointer.x}
            cy={pointer.y}
            r={5}
            fill="hsl(var(--background))"
            stroke={missedDay ? 'hsl(var(--destructive))' : 'hsl(var(--primary))'}
            strokeWidth={2.5}
          />

          <text
            x={cx}
            y={cy - 4}
            textAnchor="middle"
            fill="currentColor"
            fontSize="28"
            fontWeight="700"
            className="font-mono tabular-nums"
          >
            42 / {PRO_HORIZON_DAYS}
          </text>
          <text
            x={cx}
            y={cy + 18}
            textAnchor="middle"
            fill="currentColor"
            fillOpacity={0.65}
            fontSize="11"
            className="font-mono"
          >
            days elapsed
          </text>
        </svg>

        <p
          className={cn(
            'text-center text-[11.5px] font-mono font-bold tabular-nums mt-0.5',
            missedDay ? 'text-destructive' : 'text-primary',
          )}
        >
          {missedDay
            ? '1 flex absorbed · Day 90 holds'
            : flexLeft < PRO_FLEX_DAYS
            ? 'Flex ready · Day 90 holds'
            : '±10% buffer · On pace'}
        </p>
      </div>

      {/* 28-Day Emerald Intensity Matrix (matches DashboardActivityCard) */}
      <div className="mt-2 pt-3 border-t border-border/70">
        <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground mb-2 tabular-nums">
          <span>28-day record</span>
          <span className="inline-flex items-center gap-1">
            <span>Less</span>
            <span className="size-2 rounded-[2px] bg-muted border border-border/70" />
            <span className="size-2 rounded-[2px] bg-primary/25" />
            <span className="size-2 rounded-[2px] bg-primary/55" />
            <span className="size-2 rounded-[2px] bg-primary" />
            <span>More</span>
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5" aria-hidden="true">
          {HERO_28DAY_LEVELS.map((lvl, idx) => {
            const isToday = idx === 27;
            return (
              <span
                key={idx}
                className={cn(
                  'h-3.5 rounded-[3px] block',
                  lvl === 0 && 'bg-muted border border-border/70',
                  lvl === 1 && 'bg-primary/25',
                  lvl === 2 && 'bg-primary/50',
                  lvl === 3 && 'bg-primary/75',
                  lvl === 4 && 'bg-primary',
                  isToday && 'ring-[1.5px] ring-foreground ring-offset-1 ring-offset-card',
                )}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface MobileLandingViewProps {
  selectedScenarioId: (typeof LANDING_SCENARIOS)[number]['id'];
  onSelectScenario: (id: (typeof LANDING_SCENARIOS)[number]['id']) => void;
  activeScenario: (typeof LANDING_SCENARIOS)[number];
  missedDay: boolean;
  onSetMissedDay: (v: boolean) => void;
  focusDone: boolean;
  onToggleFocus: () => void;
  routine1Done: boolean;
  onToggleRoutine1: () => void;
  routine2Done: boolean;
  onToggleRoutine2: () => void;
  completedCount: number;
  flexLeft: number;
  regionalPricing: ReturnType<typeof getPricingByCountry>;
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (path: string) => void;
}

function MobileLandingView({
  selectedScenarioId,
  onSelectScenario,
  activeScenario,
  missedDay,
  onSetMissedDay,
  focusDone,
  onToggleFocus,
  routine1Done,
  onToggleRoutine1,
  routine2Done,
  onToggleRoutine2,
  completedCount,
  flexLeft,
  regionalPricing,
  isDark,
  onToggleTheme,
  onNavigate,
}: MobileLandingViewProps) {
  const [tasksOpen, setTasksOpen] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [showStickyCta, setShowStickyCta] = useState(false);
  const proofRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const updateSticky = () => {
      if (window.innerWidth >= 768) {
        setShowStickyCta(false);
        return;
      }
      const proof = proofRef.current;
      const close = closeRef.current;
      if (!proof || !close) return;
      const proofBottom = proof.getBoundingClientRect().bottom;
      const closeTop = close.getBoundingClientRect().top;
      setShowStickyCta(proofBottom < 120 && closeTop > window.innerHeight - 64);
    };

    updateSticky();
    window.addEventListener('scroll', updateSticky, { passive: true });
    window.addEventListener('resize', updateSticky, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateSticky);
      window.removeEventListener('resize', updateSticky);
    };
  }, []);

  const mobileCurvePath = missedDay
    ? 'M 124 72 C 148 76, 178 70, 224 54 C 258 44, 282 42, 304 42'
    : completedCount === 3
    ? 'M 124 72 C 185 50, 245 30, 304 24'
    : completedCount === 0
    ? 'M 124 72 C 185 68, 245 50, 304 44'
    : 'M 124 72 C 185 56, 245 36, 304 30';
  const mobileEndY = missedDay ? 42 : completedCount === 3 ? 24 : completedCount === 0 ? 44 : 30;

  return (
    <div className="md:hidden min-h-screen bg-background text-foreground relative pb-20">
      {/* Opaque minimal sticky header — zero blur smear, zero cramped theme pill */}
      <header className="sticky top-0 z-40 h-[52px] px-5 bg-background border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <SystemLogo size={20} className="shrink-0" />
          <span className="font-display font-bold text-sm tracking-tight text-foreground">
            Kinetic
          </span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/auth?mode=signin')}
          className="min-h-[44px] px-2 -mr-2 text-[13px] font-semibold text-muted-foreground hover:text-foreground active:scale-[0.98] transition-transform cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
        >
          Log In
        </button>
      </header>

      {/* BAND 1 — Hero Promise, Proof Bullets & Left-Anchored CTA */}
      <section className="px-5 pt-6 pb-5">
        <h1 className="font-display font-bold text-[28px] leading-[1.12] tracking-tight text-foreground">
          Miss a day.
          <br />
          <span className="text-primary">Keep your finish date.</span>
        </h1>
        <p className="mt-2 text-[14px] leading-snug text-muted-foreground">
          Finish <strong className="font-semibold text-foreground tabular-nums">30-</strong> or{' '}
          <strong className="font-semibold text-foreground tabular-nums">90-day</strong> goals without streak resets.
        </p>

        <ul className="mt-3 space-y-1 text-[13px] leading-snug text-muted-foreground">
          <li className="flex items-baseline gap-2">
            <span className="font-mono font-bold text-primary" aria-hidden="true">·</span>
            <span>
              <strong className="font-bold text-foreground tabular-nums">1</strong> focus +{' '}
              <strong className="font-bold text-foreground tabular-nums">up to 5</strong> daily routines
            </span>
          </li>
          <li className="flex items-baseline gap-2">
            <span className="font-mono font-bold text-primary" aria-hidden="true">·</span>
            <span>
              <strong className="font-bold text-foreground tabular-nums">{FREE_FLEX_DAYS}–{PRO_FLEX_DAYS}</strong> flex days absorb misses
            </span>
          </li>
          <li className="flex items-baseline gap-2">
            <span className="font-mono font-bold text-primary" aria-hidden="true">·</span>
            <span>
              <strong className="font-bold text-foreground tabular-nums">{FREE_HORIZON_DAYS}d</strong> free · Sync &amp; JSON · No card
            </span>
          </li>
        </ul>

        <Button
          variant="default"
          onClick={() => onNavigate('/onboarding')}
          className="mt-4 w-full min-h-[48px] px-5 rounded-[12px] bg-primary text-primary-foreground hover:bg-primary/90 active:scale-[0.98] transition-transform font-display text-[15px] font-semibold flex items-center justify-between shadow-primary"
        >
          <span>Start My Goal Free</span>
          <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
        </Button>
      </section>

      {/* BAND 2 — Thumb-Native Interactive Proof (Single Card on Mobile) */}
      <section className="px-5">
        <div
          ref={proofRef}
          className="rounded-[20px] border border-foreground/20 dark:border-border bg-card p-4"
        >
          {/* Single-line goal switcher — never wraps at 360px */}
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Preview goal type">
            {LANDING_SCENARIOS.map((scenario) => {
              const selected = scenario.id === selectedScenarioId;
              return (
                <button
                  key={scenario.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectScenario(scenario.id)}
                  className={cn(
                    'min-h-[44px] px-2 rounded-[10px] text-[12px] font-mono transition-transform duration-100 active:scale-[0.98] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    selected
                      ? 'bg-foreground text-background font-bold'
                      : 'bg-background text-muted-foreground border border-border',
                  )}
                >
                  {MOBILE_SCENARIO_CHIPS[scenario.id]}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-[14px] font-display font-bold text-foreground truncate">
              {activeScenario.goalTitle}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                <span className="size-2 rounded-[2px] bg-primary/40" />
                <span className="size-2 rounded-[2px] bg-primary" />
                <span className={cn('size-2 rounded-[2px]', missedDay ? 'bg-muted border border-border/70' : 'bg-primary/75')} />
                <span className="size-2 rounded-[2px] bg-primary" />
              </span>
              <span className="text-[12px] font-mono font-bold text-primary tabular-nums">
                {flexLeft}/{PRO_FLEX_DAYS} flex
              </span>
            </div>
          </div>

          {/* Direct-labeled ±10% Emerald Buffer Cone SVG */}
          <div className="mt-2.5 pt-2 pb-1 border-y border-border/70">
            <svg
              viewBox="0 0 320 132"
              className="w-full h-auto block text-foreground"
              aria-label="90-day flex buffer trajectory chart"
            >
              <line
                x1="16"
                y1="24"
                x2="304"
                y2="24"
                stroke="currentColor"
                strokeOpacity="0.22"
                strokeDasharray="4 4"
              />
              <text
                x="16"
                y="16"
                fill="currentColor"
                fillOpacity="0.65"
                fontSize="12"
                fontFamily="monospace"
              >
                Day {PRO_HORIZON_DAYS}
              </text>

              <path
                d="M 124 62 C 185 52, 245 30, 304 20 L 304 54 C 245 58, 185 78, 124 84 Z"
                fill="hsl(var(--primary))"
                fillOpacity="0.16"
              />
              <path
                d="M 124 62 C 185 52, 245 30, 304 20"
                fill="none"
                stroke="hsl(var(--primary))"
                strokeOpacity="0.5"
                strokeDasharray="3 3"
              />
              <path
                d="M 124 84 C 185 78, 245 58, 304 54"
                fill="none"
                stroke="hsl(var(--primary))"
                strokeOpacity="0.5"
                strokeDasharray="3 3"
              />
              <text
                x="298"
                y="70"
                textAnchor="end"
                fill="hsl(var(--primary))"
                fontSize="12"
                fontFamily="monospace"
                fontWeight="bold"
              >
                ±10% flex
              </text>

              <path
                d="M 16 108 C 58 102, 92 84, 124 72"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeOpacity="0.55"
                strokeLinecap="round"
              />

              <line
                x1="124"
                y1="24"
                x2="124"
                y2="110"
                stroke="currentColor"
                strokeOpacity="0.2"
                strokeDasharray="2 2"
              />
              <circle cx="124" cy="72" r="5" fill="hsl(var(--primary))" />
              <text
                x="124"
                y="126"
                textAnchor="middle"
                fill="currentColor"
                fontSize="12"
                fontFamily="monospace"
                fontWeight="bold"
              >
                Today (D42)
              </text>
              <text
                x="16"
                y="126"
                fill="currentColor"
                fillOpacity="0.55"
                fontSize="12"
                fontFamily="monospace"
              >
                D1
              </text>

              <path
                d={mobileCurvePath}
                fill="none"
                stroke="hsl(var(--primary))"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <circle cx="304" cy={mobileEndY} r="5" fill="hsl(var(--primary))" />

              {missedDay && (
                <g>
                  <circle
                    cx="164"
                    cy="72"
                    r="5"
                    fill={isDark ? WOODSMOKE['900'] : WOODSMOKE['50']}
                    stroke="hsl(var(--destructive))"
                    strokeWidth="2.5"
                  />
                  <line x1="164" y1="67" x2="164" y2="47" stroke="hsl(var(--destructive))" strokeWidth="1.5" />
                  <text
                    x="164"
                    y="39"
                    textAnchor="middle"
                    fill="hsl(var(--destructive))"
                    fontSize="12"
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    1 flex used
                  </text>
                </g>
              )}
            </svg>
          </div>

          {/* Direct thumb toggle right under chart */}
          <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Simulate missed day">
            <button
              type="button"
              aria-pressed={!missedDay}
              onClick={() => onSetMissedDay(false)}
              className={cn(
                'min-h-[44px] px-2.5 rounded-[10px] text-[12px] font-semibold border transition-transform duration-100 active:scale-[0.98] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                !missedDay
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background text-foreground border-border',
              )}
            >
              Normal pace
            </button>
            <button
              type="button"
              aria-pressed={missedDay}
              onClick={() => onSetMissedDay(true)}
              className={cn(
                'min-h-[44px] px-2.5 rounded-[10px] text-[12px] font-semibold border transition-transform duration-100 active:scale-[0.98] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                missedDay
                  ? 'bg-foreground text-background border-foreground'
                  : 'bg-background text-foreground border-border',
              )}
            >
              Miss 1 day
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between text-[12px] font-mono tabular-nums">
            <span className="text-muted-foreground">Outcome</span>
            <span className="font-bold text-primary">
              {missedDay
                ? `1 flex used · Day ${PRO_HORIZON_DAYS} holds`
                : completedCount === 3
                ? `Ahead · Day ${PRO_HORIZON_DAYS} holds`
                : `On pace · Day ${PRO_HORIZON_DAYS} holds`}
            </span>
          </div>

          {/* Expandable today's plan disclosure (keeps chart + miss test in 1 viewport) */}
          <div className="mt-2.5 pt-2 border-t border-border/70">
            <button
              type="button"
              aria-expanded={tasksOpen}
              onClick={() => setTasksOpen((v) => !v)}
              className="w-full min-h-[44px] flex items-center justify-between gap-2 text-[12px] font-semibold text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
            >
              <span className="truncate">Preview today&apos;s plan (2 of up to 5)</span>
              <span className="inline-flex items-center gap-1 font-mono text-muted-foreground shrink-0 tabular-nums">
                {completedCount}/3
                {tasksOpen ? <ChevronUp className="size-3.5" aria-hidden="true" /> : <ChevronDown className="size-3.5" aria-hidden="true" />}
              </span>
            </button>

            {tasksOpen && (
              <div className="divide-y divide-border/70 pb-1">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={focusDone}
                  onClick={onToggleFocus}
                  className="w-full min-h-[44px] py-2 flex items-center gap-3 text-left cursor-pointer"
                >
                  <span
                    className={cn(
                      'size-5 rounded-md border flex items-center justify-center shrink-0',
                      focusDone ? 'bg-foreground border-foreground text-background' : 'border-border bg-background',
                    )}
                  >
                    {focusDone && <Check className="size-3 stroke-[3]" aria-hidden="true" />}
                  </span>
                  <span className={cn('text-[13px] font-semibold min-w-0 flex-1 truncate', focusDone && 'line-through text-muted-foreground')}>
                    {activeScenario.focusTitle}
                  </span>
                  <span className="text-[12px] font-mono text-muted-foreground shrink-0">Focus</span>
                </button>

                <button
                  type="button"
                  role="checkbox"
                  aria-checked={routine1Done}
                  onClick={onToggleRoutine1}
                  className="w-full min-h-[44px] py-2 flex items-center gap-3 text-left cursor-pointer"
                >
                  <span
                    className={cn(
                      'size-4 rounded border flex items-center justify-center shrink-0',
                      routine1Done ? 'bg-foreground border-foreground text-background' : 'border-border bg-background',
                    )}
                  >
                    {routine1Done && <Check className="size-2.5 stroke-[3]" aria-hidden="true" />}
                  </span>
                  <span className={cn('text-[13px] min-w-0 flex-1 truncate', routine1Done && 'line-through text-muted-foreground')}>
                    {activeScenario.routine1}
                  </span>
                  <span className="text-[12px] font-mono text-muted-foreground shrink-0 tabular-nums">
                    {activeScenario.routine1Duration}
                  </span>
                </button>

                <button
                  type="button"
                  role="checkbox"
                  aria-checked={routine2Done}
                  onClick={onToggleRoutine2}
                  className="w-full min-h-[44px] py-2 flex items-center gap-3 text-left cursor-pointer"
                >
                  <span
                    className={cn(
                      'size-4 rounded border flex items-center justify-center shrink-0',
                      routine2Done ? 'bg-foreground border-foreground text-background' : 'border-border bg-background',
                    )}
                  >
                    {routine2Done && <Check className="size-2.5 stroke-[3]" aria-hidden="true" />}
                  </span>
                  <span className={cn('text-[13px] min-w-0 flex-1 truncate', routine2Done && 'line-through text-muted-foreground')}>
                    {activeScenario.routine2}
                  </span>
                  <span className="text-[12px] font-mono text-muted-foreground shrink-0 tabular-nums">
                    {activeScenario.routine2Duration}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* BAND 3 — 3-Rule Anti-Overload System (Unboxed Hairline List + Micro-Visuals) */}
      <section className="px-5 pt-10 pb-8">
        <h2 className="font-display font-bold text-[22px] leading-[1.18] tracking-tight text-foreground">
          1 focus. 5 routines. 10% flex.
        </h2>

        <div className="mt-4 border-t border-border divide-y divide-border">
          <div className="py-4 flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-3.5 min-w-0">
              <span className="font-mono font-bold text-base tabular-nums w-7 shrink-0 text-primary">01</span>
              <div className="min-w-0">
                <h3 className="text-[15px] font-bold text-foreground leading-snug">
                  <span className="tabular-nums">1</span> daily focus
                </h3>
                <p className="text-[13px] text-muted-foreground mt-0.5 leading-snug">
                  Moves your date more than <strong className="font-semibold text-foreground tabular-nums">15</strong> guilt boxes.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
              <span className="w-5 h-2 rounded-full bg-primary" />
              <span className="size-1.5 rounded-full bg-muted-foreground/30" />
              <span className="size-1.5 rounded-full bg-muted-foreground/30" />
              <span className="size-1.5 rounded-full bg-muted-foreground/30" />
            </div>
          </div>

          <div className="py-4 flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-3.5 min-w-0">
              <span className="font-mono font-bold text-base tabular-nums w-7 shrink-0 text-primary">02</span>
              <div className="min-w-0">
                <h3 className="text-[15px] font-bold text-foreground leading-snug">
                  Up to <span className="tabular-nums">5</span> routines
                </h3>
                <p className="text-[13px] text-muted-foreground mt-0.5 leading-snug">
                  <strong className="font-semibold text-foreground tabular-nums">2s</strong> log,{' '}
                  <strong className="font-semibold text-foreground tabular-nums">5s</strong> undo, Android widgets.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
              <span className="size-2 rounded-[2px] bg-primary" />
              <span className="size-2 rounded-[2px] bg-primary/75" />
              <span className="size-2 rounded-[2px] bg-primary/50" />
              <span className="size-2 rounded-[2px] bg-primary/25" />
              <span className="size-2 rounded-[2px] bg-muted border border-border" />
            </div>
          </div>

          <div className="py-4 flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-3.5 min-w-0">
              <span className="font-mono font-bold text-base tabular-nums w-7 shrink-0 text-primary">03</span>
              <div className="min-w-0">
                <h3 className="text-[15px] font-bold text-foreground leading-snug">
                  <span className="tabular-nums">±10%</span> flex days
                </h3>
                <p className="text-[13px] text-muted-foreground mt-0.5 leading-snug">
                  <strong className="font-semibold text-foreground tabular-nums">{FREE_FLEX_DAYS}</strong> on{' '}
                  <strong className="font-semibold text-foreground tabular-nums">{FREE_HORIZON_DAYS}d</strong> ·{' '}
                  <strong className="font-semibold text-foreground tabular-nums">{PRO_FLEX_DAYS}</strong> on{' '}
                  <strong className="font-semibold text-foreground tabular-nums">{PRO_HORIZON_DAYS}d</strong>. Pause anytime.
                </p>
              </div>
            </div>
            <svg viewBox="0 0 44 20" className="w-11 h-5 shrink-0" aria-hidden="true">
              <path d="M 4 14 Q 24 8 42 4 L 42 12 Q 24 14 4 16 Z" fill="hsl(var(--primary))" fillOpacity="0.22" />
              <path d="M 4 15 Q 24 11 42 8" fill="none" stroke="hsl(var(--primary))" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
        </div>
      </section>

      {/* BAND 4 — Unified Flat Contrast Ledger + Visual Timeline Strip (0 Nested Boxes) */}
      <section className="px-5 py-8 bg-muted/30 border-y border-border">
        <h2 className="font-display font-bold text-[22px] leading-[1.18] tracking-tight text-foreground">
          Finish dates beat streaks.
        </h2>

        <div className="mt-4 py-3 border-y border-border/80 space-y-2 text-[12px] font-mono tabular-nums" aria-hidden="true">
          <div className="flex items-center justify-between gap-2 text-muted-foreground">
            <span className="w-20 shrink-0 whitespace-nowrap">✗ Streaks</span>
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="size-2 rounded-full bg-muted-foreground/50" />
              <span className="size-2 rounded-full bg-muted-foreground/50" />
              <span className="size-2 rounded-full bg-muted-foreground/50" />
              <span className="text-destructive font-bold">✕</span>
              <span className="text-destructive font-bold">Day 0</span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-foreground">
            <span className="w-20 shrink-0 whitespace-nowrap font-bold text-primary">✓ Kinetic</span>
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="size-2 rounded-full bg-primary" />
              <span className="size-2 rounded-full bg-primary" />
              <span className="size-2 rounded-full bg-destructive/75" />
              <span className="size-2 rounded-full bg-primary" />
              <span className="font-bold text-primary">Day {PRO_HORIZON_DAYS}</span>
            </span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-12 gap-1.5 pb-2 border-b border-foreground/80 text-[12px] font-mono">
          <span className="col-span-4 text-muted-foreground">When</span>
          <span className="col-span-4 text-destructive">✗ Streaks</span>
          <span className="col-span-4 font-bold text-primary">✓ Kinetic</span>
        </div>

        <div className="divide-y divide-border/80 text-[12px] leading-snug">
          <div className="py-3 grid grid-cols-12 gap-1.5 items-baseline">
            <span className="col-span-4 font-semibold text-foreground">Miss 1 day</span>
            <span className="col-span-4 text-muted-foreground">Back to Day 0</span>
            <span className="col-span-4 font-semibold text-foreground">
              <strong className="font-bold tabular-nums">1</strong> flex holds date
            </span>
          </div>
          <div className="py-3 grid grid-cols-12 gap-1.5 items-baseline">
            <span className="col-span-4 font-semibold text-foreground">Daily load</span>
            <span className="col-span-4 text-muted-foreground">10–20 overdue</span>
            <span className="col-span-4 font-semibold text-foreground">
              <strong className="font-bold tabular-nums">1</strong> focus + <strong className="font-bold tabular-nums">5</strong> max
            </span>
          </div>
          <div className="py-3 grid grid-cols-12 gap-1.5 items-baseline">
            <span className="col-span-4 font-semibold text-foreground">Progress</span>
            <span className="col-span-4 text-muted-foreground">Chain only</span>
            <span className="col-span-4 font-semibold text-foreground">Live finish date</span>
          </div>
          <div className="py-3 grid grid-cols-12 gap-1.5 items-baseline">
            <span className="col-span-4 font-semibold text-foreground">Your logs</span>
            <span className="col-span-4 text-muted-foreground">Locked sync</span>
            <span className="col-span-4 font-semibold text-foreground">Free sync + JSON</span>
          </div>
        </div>

        <p className="mt-4 pt-3 border-t border-border/80 text-[12px] text-muted-foreground">
          <strong className="font-semibold text-foreground tabular-nums">0</strong> XP pets, streak flames, or AI fluff.
        </p>
      </section>

      {/* BAND 5 — Anti-Ransom Trust & Honest Limits */}
      <section className="px-5 py-8">
        <h2 className="font-display font-bold text-[22px] leading-[1.18] tracking-tight text-foreground">
          No ransom. No card.
        </h2>

        <div className="mt-4 border-t border-border divide-y divide-border text-[13px]">
          <div className="py-3.5">
            <div className="font-bold text-foreground">
              <span className="tabular-nums">{FREE_HORIZON_DAYS}d</span> free core
            </div>
            <div className="text-muted-foreground mt-0.5 leading-snug">
              <strong className="font-semibold text-foreground tabular-nums">1</strong> focus +{' '}
              <strong className="font-semibold text-foreground tabular-nums">5</strong> routines ·{' '}
              <strong className="font-semibold text-foreground tabular-nums">{FREE_FLEX_DAYS}</strong> flex · Free sync &amp; JSON.
            </div>
          </div>
          <div className="py-3.5">
            <div className="font-bold text-foreground">
              <span className="tabular-nums">{REVERSE_TRIAL_DAYS}d</span> Pro preview
            </div>
            <div className="text-muted-foreground mt-0.5 leading-snug">
              <strong className="font-semibold text-foreground tabular-nums">{PRO_HORIZON_DAYS}d</strong> goals (
              <strong className="font-semibold text-foreground tabular-nums">{PRO_FLEX_DAYS}</strong> flex) &amp; Guide shifts.{' '}
              <strong className="font-semibold text-foreground tabular-nums">0</strong> card needed.
            </div>
          </div>
          <div className="py-3.5">
            <div className="font-bold text-foreground">
              <span className="tabular-nums">2-tap</span> cancel &amp; deletion
            </div>
            <div className="text-muted-foreground mt-0.5 leading-snug">
              Web + Android now. iOS &amp; billing pause planned.
            </div>
          </div>
        </div>

        <div className="border-t border-b border-border">
          <button
            type="button"
            aria-expanded={pricingOpen}
            onClick={() => setPricingOpen((v) => !v)}
            className="w-full min-h-[44px] flex items-center justify-between text-[13px] font-semibold text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
          >
            <span>Planned Pro pricing</span>
            <span className="inline-flex items-center gap-1 font-mono text-[12px] text-muted-foreground">
              {pricingOpen ? 'Hide' : 'Show'}
              {pricingOpen ? <ChevronUp className="size-3.5" aria-hidden="true" /> : <ChevronDown className="size-3.5" aria-hidden="true" />}
            </span>
          </button>

          {pricingOpen && (
            <div className="pb-3.5 text-[12px] font-mono leading-relaxed tabular-nums text-foreground">
              <div>
                {BILLING_LIVE
                  ? `${regionalPricing.monthly.displayPrice}/mo · ${regionalPricing.annual.displayPrice}/yr (${regionalPricing.annual.perMonthEquivalent ?? regionalPricing.monthly.displayPrice + '/mo'}) · ${regionalPricing.lifetime.displayPrice} once`
                  : `Free in Early Access · Planned: ${regionalPricing.annual.displayPrice}/yr (${regionalPricing.annual.perMonthEquivalent ?? regionalPricing.monthly.displayPrice + '/mo'}) or ${regionalPricing.lifetime.displayPrice} once`}
              </div>
              <div className="text-muted-foreground mt-1">
                2-tap cancel · Clean account deletion
              </div>
            </div>
          )}
        </div>
      </section>

      {/* BAND 6 — Quiet Unboxed Close */}
      <section ref={closeRef} className="px-5 pt-6 pb-8 border-t border-border">
        <h2 className="font-display font-bold text-[24px] leading-[1.15] tracking-tight text-foreground">
          Finish your next goal.
        </h2>
        <p className="mt-1.5 text-[13px] text-muted-foreground">
          <strong className="font-semibold text-foreground tabular-nums">3</strong> steps · ~
          <strong className="font-semibold text-foreground tabular-nums">60s</strong> ·{' '}
          <strong className="font-semibold text-foreground tabular-nums">0</strong> card required
        </p>

        <Button
          variant="default"
          onClick={() => onNavigate('/onboarding')}
          className="mt-4 w-full min-h-[48px] px-5 rounded-[12px] bg-primary text-primary-foreground hover:bg-primary/90 active:scale-[0.98] transition-transform font-display text-[15px] font-semibold flex items-center justify-between shadow-primary"
        >
          <span>Start My Goal Free</span>
          <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
        </Button>

        <Button
          variant="outline"
          onClick={() => onNavigate('/auth?mode=signin')}
          className="mt-2.5 w-full min-h-[44px] rounded-[12px] text-[13px] font-semibold"
        >
          Already have an account? Log In
        </Button>
      </section>

      {/* Minimal Mobile Footer with Theme Toggle */}
      <footer className="px-5 py-6 border-t border-border text-[12px] text-muted-foreground space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SystemLogo size={20} />
            <span className="font-display font-semibold text-sm text-foreground">Kinetic</span>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
            className="min-h-[44px] px-3 rounded-[10px] border border-border bg-card text-foreground text-[12px] font-mono font-medium inline-flex items-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {isDark ? <Sun className="size-3.5" aria-hidden="true" /> : <Moon className="size-3.5" aria-hidden="true" />}
            <span>{isDark ? 'Light' : 'Dark'}</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-x-2 gap-y-1 font-mono">
          <button type="button" onClick={() => onNavigate('/privacy')} className="min-h-[44px] text-left hover:text-foreground cursor-pointer">Privacy</button>
          <button type="button" onClick={() => onNavigate('/terms')} className="min-h-[44px] text-left hover:text-foreground cursor-pointer">Terms</button>
          <button type="button" onClick={() => onNavigate('/cookies')} className="min-h-[44px] text-left hover:text-foreground cursor-pointer">Cookies</button>
          <button type="button" onClick={() => onNavigate('/refund-policy')} className="min-h-[44px] text-left hover:text-foreground cursor-pointer">Refunds</button>
          <button type="button" onClick={() => onNavigate('/account-deletion')} className="min-h-[44px] text-left hover:text-foreground cursor-pointer">Delete Data</button>
          <span className="min-h-[44px] flex items-center text-muted-foreground">© 2026</span>
        </div>
      </footer>

      {/* Slim Sticky Bottom Thumb CTA (Bands 3–5 only) */}
      {showStickyCta && (
        <div className="fixed bottom-0 inset-x-0 z-50 px-5 py-2.5 bg-background border-t border-border flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[12px] font-bold text-foreground truncate">Keep your finish date.</div>
            <div className="text-[12px] font-mono text-muted-foreground">Free · No card</div>
          </div>
          <Button
            variant="default"
            onClick={() => onNavigate('/onboarding')}
            className="min-h-[44px] px-4 rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/90 active:scale-[0.98] transition-transform font-display text-[13px] font-semibold shrink-0 shadow-primary"
          >
            <span>Start Free</span>
            <ArrowRight className="size-3.5 ml-1.5" aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  );
}

export default function Landing() {
  const navigate = useNavigate();
  const { resolvedMode, setMode } = useThemeContext();
  const isDark = resolvedMode === 'dark';
  const shouldReduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();

  // Task Completion State for Live Trajectory Engine
  const [selectedScenarioId, setSelectedScenarioId] = useState<(typeof LANDING_SCENARIOS)[number]['id']>('5k');
  const [missedDay, setMissedDay] = useState<boolean>(false);
  const [focusDone, setFocusDone] = useState<boolean>(true);
  const [routine1Done, setRoutine1Done] = useState<boolean>(true);
  const [routine2Done, setRoutine2Done] = useState<boolean>(false);
  const [hoveredStep, setHoveredStep] = useState<number | null>(null);

  const activeScenario = useMemo(
    () => LANDING_SCENARIOS.find((s) => s.id === selectedScenarioId) ?? LANDING_SCENARIOS[0],
    [selectedScenarioId],
  );

  const regionalPricing = useMemo(() => {
    const loc = resolveTimezoneLocation();
    return getPricingByCountry(loc.countryCode || undefined);
  }, []);

  // Target element refs for precision human mouse simulation
  const consoleRef = useRef<HTMLDivElement | null>(null);
  const focusBoxRef = useRef<HTMLDivElement | null>(null);
  const routine1BoxRef = useRef<HTMLDivElement | null>(null);
  const routine2BoxRef = useRef<HTMLDivElement | null>(null);
  const graphNodeRef = useRef<HTMLDivElement | null>(null);
  const todayCircleRef = useRef<SVGCircleElement | null>(null);
  const velocityBadgeRef = useRef<HTMLDivElement | null>(null);
  const missBtnRef = useRef<HTMLButtonElement | null>(null);
  const resetBtnRef = useRef<HTMLButtonElement | null>(null);
  const inactivityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Video Sneak Peek Walkthrough Engine
  const [isPlayingWalkthrough, setIsPlayingWalkthrough] = useState<boolean>(true);
  const [videoElapsedSec, setVideoElapsedSec] = useState<number>(0);
  const [simCursorPos, setSimCursorPos] = useState<{ x: number; y: number }>({ x: 260, y: 140 });
  const [isClicking, setIsClicking] = useState<boolean>(false);
  const [activePressedTarget, setActivePressedTarget] = useState<string | null>(null);
  const [cursorLabel, setCursorLabel] = useState<string>('1 Focus / Day');

  // User activity tracker: immediately hides simulated cursor on touch/click, resumes tour after 4s idle
  const handleUserActivity = useCallback(() => {
    setIsPlayingWalkthrough(false);
    if (inactivityTimerRef.current) {
      clearTimeout(inactivityTimerRef.current);
    }
    inactivityTimerRef.current = setTimeout(() => {
      setIsPlayingWalkthrough(true);
    }, 4000);
  }, []);

  // Responsive desktop detection for Three Steps hover expansion
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : false
  );
  useEffect(() => {
    const updateSize = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // Viewport intersection observer: only run walkthrough when console is visible
  const [isConsoleVisible, setIsConsoleVisible] = useState<boolean>(false);
  useEffect(() => {
    const el = document.getElementById('sneak-peek-frame');
    if (!el) return;
    if (!('IntersectionObserver' in window)) {
      setIsConsoleVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          setIsConsoleVisible(entry.isIntersecting);
        });
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Passive user activity listener on console container
  useEffect(() => {
    const el = consoleRef.current;
    if (!el) return;
    const onUserInteract = () => handleUserActivity();
    el.addEventListener('click', onUserInteract, { passive: true });
    return () => el.removeEventListener('click', onUserInteract);
  }, [handleUserActivity]);

  // -- TRAJECTORY MATHEMATICS & FIXED PAST CONTINUITY --
  const completedCount = (focusDone ? 1 : 0) + (routine1Done ? 1 : 0) + (routine2Done ? 1 : 0);

  // Dynamic velocity index based on task thrust & optional simulated miss
  const missPenalty = missedDay ? 8 : 0;
  const todayScore = Math.max(
    36,
    (focusDone ? 35 : 0) + (routine1Done ? 10 : 0) + (routine2Done ? 10 : 0) + 45 - missPenalty,
  );
  const velocityNum = parseFloat((todayScore / 80).toFixed(2));
  const isAhead = !missedDay && velocityNum >= 1.05;
  const isInBuffer = velocityNum >= 0.90 || (missedDay && focusDone);
  const flexLeft = Math.max(0, PRO_FLEX_DAYS - (missedDay ? 1 : 0) - (!focusDone ? 1 : 0));
  const daysMargin = focusDone
    ? routine1Done && routine2Done
      ? missedDay ? 4 : 16
      : routine1Done || routine2Done
      ? missedDay ? 2 : 11
      : missedDay ? 0 : 6
    : routine1Done || routine2Done
    ? 1
    : -4;

  // Coordinate Grid: 500 x 210
  const startX = 32;
  const startY = 166;
  const fixedTodayX = 220;
  const fixedTodayY = 104;
  const endX = 465;
  const targetHorizonY = 54;

  // -- 1. PAST HISTORICAL LINE: COMPLETELY FIXED --
  const historicalPath = `M ${startX},${startY} C ${startX + 50},${startY - 6} 174,129 ${fixedTodayX},${fixedTodayY}`;

  // -- 2. FIXED NOMINAL ±10% BUFFER CORRIDOR --
  const bufferUpperPath = `M ${fixedTodayX},96 C ${fixedTodayX + 60},84 ${endX - 60},40 ${endX},36`;
  const bufferLowerPath = `M ${fixedTodayX},112 C ${fixedTodayX + 60},104 ${endX - 60},68 ${endX},72`;
  const bufferPolygon = `M ${fixedTodayX},96 C ${fixedTodayX + 60},84 ${endX - 60},40 ${endX},36 L ${endX},72 C ${endX - 60},68 ${fixedTodayX + 60},104 ${fixedTodayX},112 Z`;

  // -- 3. ONLY THE CURVED LINE AFTER TODAY MOVES DYNAMICALLY --
  const baseEndY = focusDone
    ? routine1Done && routine2Done
      ? 39.5
      : routine1Done || routine2Done
      ? 46.5
      : 53
    : routine1Done || routine2Done
    ? 66
    : 74;
  const projectedEndY = Math.min(71, baseEndY + (missedDay ? 7 : 0));

  const ctrl1X = fixedTodayX + 55;
  const ctrl1Y = missedDay
    ? fixedTodayY + 12
    : fixedTodayY - (fixedTodayY - projectedEndY) * 0.42;
  const ctrl2X = endX - 55;
  const ctrl2Y = projectedEndY + 5.5;
  const projectedPath = `M ${fixedTodayX},${fixedTodayY} C ${ctrl1X},${ctrl1Y} ${ctrl2X},${ctrl2Y} ${endX},${projectedEndY}`;

  // -- SNEAK PEEK AUTO-PLAYING SIMULATED MOUSE ENGINE --
  useEffect(() => {
    if (shouldReduceMotion || !isPlayingWalkthrough || !isConsoleVisible) return;

    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let tickerId: ReturnType<typeof setInterval> | null = null;

    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        timeoutId = setTimeout(() => {
          if (!cancelled) resolve();
        }, ms);
      });

    let startTime = Date.now();
    tickerId = setInterval(() => {
      if (cancelled) return;
      const elapsed = Math.floor((Date.now() - startTime) / 1000) % 16;
      setVideoElapsedSec(elapsed);
    }, 200);

    const getTargetPos = (
      el: HTMLElement | SVGElement | null,
      fallback: { x: number; y: number }
    ) => {
      if (!consoleRef.current || !el) return fallback;
      const parentRect = consoleRef.current.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      if (parentRect.width === 0 || elRect.width === 0) return fallback;
      const rawX = elRect.left - parentRect.left + elRect.width / 2;
      const rawY = elRect.top - parentRect.top + elRect.height / 2;
      return {
        x: Math.max(16, Math.min(parentRect.width - 24, rawX)),
        y: Math.max(16, Math.min(parentRect.height - 24, rawY)),
      };
    };

    const runScript = async () => {
      await wait(150);
      if (cancelled) return;

      while (!cancelled) {
        startTime = Date.now();
        setVideoElapsedSec(0);

        setMissedDay(false);
        setFocusDone(false);
        setRoutine1Done(false);
        setRoutine2Done(false);
        setIsClicking(false);
        setActivePressedTarget(null);
        setCursorLabel('1 Focus / Day');

        const initTarget = getTargetPos(focusBoxRef.current, { x: 300, y: 180 });
        setSimCursorPos({ x: initTarget.x + 24, y: initTarget.y + 28 });

        await wait(850);
        if (cancelled) return;
        const focusPos = getTargetPos(focusBoxRef.current, { x: 300, y: 180 });
        setSimCursorPos(focusPos);

        await wait(550);
        if (cancelled) return;

        setIsClicking(true);
        setActivePressedTarget('focus');
        setCursorLabel('Finish Date Holds');
        setFocusDone(true);
        await wait(320);
        if (cancelled) return;

        setIsClicking(false);
        setActivePressedTarget(null);

        await wait(950);
        if (cancelled) return;

        setCursorLabel('Test a Miss');
        const missPos = getTargetPos(missBtnRef.current, { x: 320, y: 170 });
        setSimCursorPos({ x: missPos.x, y: missPos.y + 6 });

        await wait(550);
        if (cancelled) return;
        setIsClicking(true);
        setActivePressedTarget('miss');
        setCursorLabel('Flex Covers It');
        setMissedDay(true);
        await wait(320);
        if (cancelled) return;
        setIsClicking(false);
        setActivePressedTarget(null);

        await wait(1200);
        if (cancelled) return;

        setCursorLabel('Routine 1');
        const r1Pos = getTargetPos(routine1BoxRef.current, { x: 300, y: 240 });
        setSimCursorPos(r1Pos);
        await wait(650);
        if (cancelled) return;

        await wait(250);
        if (cancelled) return;
        setIsClicking(true);
        setActivePressedTarget('routine1');
        setCursorLabel('Back on Pace');
        setRoutine1Done(true);
        await wait(320);
        if (cancelled) return;

        setIsClicking(false);
        setActivePressedTarget(null);
        await wait(650);
        if (cancelled) return;

        setCursorLabel('Today · Flex Cone');
        const todayPos = getTargetPos(todayCircleRef.current, { x: 180, y: 130 });
        setSimCursorPos(todayPos);
        await wait(1150);
        if (cancelled) return;

        setCursorLabel('Routine 2');
        const r2Pos = getTargetPos(routine2BoxRef.current, { x: 300, y: 300 });
        setSimCursorPos(r2Pos);
        await wait(750);
        if (cancelled) return;

        await wait(250);
        if (cancelled) return;
        setIsClicking(true);
        setActivePressedTarget('routine2');
        setCursorLabel('Ahead of Schedule');
        setMissedDay(false);
        setRoutine2Done(true);
        await wait(320);
        if (cancelled) return;

        setIsClicking(false);
        setActivePressedTarget(null);
        await wait(750);
        if (cancelled) return;

        const badgePos = getTargetPos(velocityBadgeRef.current, { x: 420, y: 55 });
        setSimCursorPos(badgePos);
        await wait(1250);
        if (cancelled) return;

        setCursorLabel('Reset Loop');
        const resetPos = getTargetPos(resetBtnRef.current, { x: 420, y: 170 });
        setSimCursorPos(resetPos);
        await wait(700);
        if (cancelled) return;

        setIsClicking(true);
        setActivePressedTarget('reset');
        setMissedDay(false);
        setFocusDone(false);
        setRoutine1Done(false);
        setRoutine2Done(false);
        await wait(320);
        if (cancelled) return;

        setIsClicking(false);
        setActivePressedTarget(null);
        await wait(700);
        if (cancelled) return;
      }
    };

    runScript();

    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
      if (tickerId) clearInterval(tickerId);
    };
  }, [isPlayingWalkthrough, isConsoleVisible, shouldReduceMotion]);

  return (
    <div className="min-h-screen bg-background relative overflow-x-clip text-foreground selection:bg-foreground/20 selection:text-foreground">
      {/* Dedicated Mobile Landing (6-band wireframe hierarchy, zero desktop compression) */}
      <MobileLandingView
        selectedScenarioId={selectedScenarioId}
        onSelectScenario={setSelectedScenarioId}
        activeScenario={activeScenario}
        missedDay={missedDay}
        onSetMissedDay={setMissedDay}
        focusDone={focusDone}
        onToggleFocus={() => setFocusDone((v) => !v)}
        routine1Done={routine1Done}
        onToggleRoutine1={() => setRoutine1Done((v) => !v)}
        routine2Done={routine2Done}
        onToggleRoutine2={() => setRoutine2Done((v) => !v)}
        completedCount={completedCount}
        flexLeft={flexLeft}
        regionalPricing={regionalPricing}
        isDark={isDark}
        onToggleTheme={() => setMode(isDark ? 'light' : 'dark')}
        onNavigate={navigate}
      />

      {/* Desktop Landing Layout (preserved at md+ viewports) */}
      <div className="hidden md:block">
      {/* Scroll Scrub Progress Bar (Neon Emerald) */}
      <motion.div
        style={{ scaleX: scrollYProgress, transformOrigin: '0%' }}
        className="fixed top-0 inset-x-0 h-[2.5px] bg-primary z-[70] pointer-events-none opacity-95 shadow-[0_0_12px_hsl(var(--primary)/0.45)]"
      />

      {/* Monochromatic Kinetic Mesh Background */}
      <MonochromaticMeshBackground />

      {/* Woodsmoke Frosted Atmosphere Overlay */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden isolate" aria-hidden="true">
        <div
          className="absolute inset-0 transition-colors duration-300"
          style={{
            backgroundColor: isDark
              ? hexToRgba(WOODSMOKE['950'], 0.14)
              : hexToRgba(WOODSMOKE['50'], 0.18),
          }}
        />
        <div
          className="absolute inset-0 transition-opacity"
          style={{
            background: isDark
              ? `linear-gradient(135deg, ${hexToRgba(WOODSMOKE['50'], 0.05)} 0%, ${hexToRgba(WOODSMOKE['50'], 0.01)} 35%, transparent 65%)`
              : `linear-gradient(135deg, ${hexToRgba(WOODSMOKE['50'], 0.36)} 0%, ${hexToRgba(WOODSMOKE['50'], 0.08)} 35%, transparent 65%)`,
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background: isDark
              ? `radial-gradient(ellipse 55% 42% at 50% 32%, ${hexToRgba(WOODSMOKE['950'], 0.32)} 0%, ${hexToRgba(WOODSMOKE['950'], 0.12)} 50%, transparent 75%)`
              : `radial-gradient(ellipse 55% 42% at 50% 32%, ${hexToRgba(WOODSMOKE['50'], 0.4)} 0%, ${hexToRgba(WOODSMOKE['50'], 0.16)} 50%, transparent 75%)`,
          }}
        />
        <div className="absolute inset-0 border border-foreground/[0.04]" />
      </div>

      {/* Progressive Top Glass Wash */}
      <div className="fixed top-0 inset-x-0 h-20 pointer-events-none z-40 bg-gradient-to-b from-background/85 via-background/40 to-transparent backdrop-blur-[3px]" />

      {/* Liquid Frosted Glass Floating Navbar (Island Dock) */}
      <AtmosphericLift yOffset={-16} duration={0.8} className="fixed top-3 sm:top-5 inset-x-3 sm:inset-x-6 md:inset-x-8 max-w-5xl mx-auto z-50">
        <header className="w-full kinetic-glass-island rounded-2xl md:rounded-full px-3.5 sm:px-5 py-2 sm:py-2.5 transition-colors duration-200">
          <div className="flex items-center justify-between gap-3 sm:gap-4">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <SystemLogo size={22} className="sm:hidden shrink-0" />
              <SystemLogo size={26} className="hidden sm:block shrink-0" />
              <div className="min-w-0 flex items-center gap-2">
                <span className="font-display font-extrabold text-xs sm:text-sm tracking-tight text-foreground uppercase truncate">
                  Kinetic
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              <TactileThemeToggle />

              <Magnetic strength={0.18}>
                <Button
                  variant="default"
                  size="sm"
                  data-cuelume-press="press"
                  data-cuelume-release="release"
                  data-cuelume-hover="tick"
                  onClick={() => navigate('/auth?mode=signin')}
                  className="text-xs px-4 min-h-[44px] sm:min-h-[38px] font-display font-semibold bg-foreground text-background hover:bg-foreground/90 shadow-xs active:scale-[0.96] rounded-full transition-transform whitespace-nowrap"
                >
                  <span>Log In</span>
                </Button>
              </Magnetic>
            </div>
          </div>
        </header>
      </AtmosphericLift>

      {/* -- HERO SECTION: F-PATTERN CORE PROMISE + RIGHT BRAND TELEMETRY INSTRUMENT -- */}
      <section className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 md:px-8 pt-24 sm:pt-32 pb-8 sm:pb-12 text-left isolate">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="md:col-span-7">
            <MysteriousClipReveal direction="horizontal" duration={0.9} delay={0.08} showLaserGlint={true} className="mb-3 sm:mb-4">
              <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-[54px] tracking-tight leading-[1.08] text-foreground">
                Miss a day.
                <br />
                <span className="text-primary">Keep your finish date.</span>
              </h1>
            </MysteriousClipReveal>

            <AtmosphericLift yOffset={16} duration={0.65} delay={0.16} className="mb-4 sm:mb-5">
              <p className="text-sm sm:text-lg font-medium text-muted-foreground leading-snug text-pretty">
                Finish <strong className="font-semibold text-foreground tabular-nums">30-</strong> or{' '}
                <strong className="font-semibold text-foreground tabular-nums">90-day</strong> goals without fragile streak resets.
              </p>
            </AtmosphericLift>

            <AtmosphericLift yOffset={16} duration={0.65} delay={0.22} className="mb-6 sm:mb-7">
              <ul className="space-y-1.5 text-sm sm:text-[15px] text-muted-foreground">
                <li className="flex items-baseline gap-2.5">
                  <span className="font-mono font-bold text-primary select-none" aria-hidden="true">·</span>
                  <span>
                    <strong className="font-bold text-foreground tabular-nums">1</strong> main focus +{' '}
                    <strong className="font-bold text-foreground tabular-nums">up to 5</strong> daily routines—zero 20-item bloat.
                  </span>
                </li>
                <li className="flex items-baseline gap-2.5">
                  <span className="font-mono font-bold text-primary select-none" aria-hidden="true">·</span>
                  <span>
                    <strong className="font-bold text-foreground tabular-nums">{FREE_FLEX_DAYS}–{PRO_FLEX_DAYS}</strong> built-in flex days absorb sick days and travel.
                  </span>
                </li>
                <li className="flex items-baseline gap-2.5">
                  <span className="font-mono font-bold text-primary select-none" aria-hidden="true">·</span>
                  <span>
                    <strong className="font-bold text-foreground tabular-nums">{FREE_HORIZON_DAYS}-day</strong> cycles free · Cloud sync &amp; JSON export ·{' '}
                    <strong className="font-bold text-foreground tabular-nums">0</strong> card needed.
                  </span>
                </li>
              </ul>
            </AtmosphericLift>

            <AtmosphericLift yOffset={14} duration={0.6} delay={0.28} className="flex flex-wrap items-center justify-start gap-4">
              <Magnetic strength={0.25}>
                <Button
                  variant="default"
                  data-cuelume-press="press"
                  data-cuelume-release="release"
                  data-cuelume-hover="tick"
                  onClick={() => navigate('/onboarding')}
                  className="w-full sm:w-auto min-h-[44px] h-11 sm:h-12 px-7 sm:px-8 font-display text-xs sm:text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-primary active:scale-[0.96] rounded-[12px] group transition-transform whitespace-nowrap"
                >
                  <span>Start My Goal Free</span>
                  <ArrowRight className="size-4 ml-2 transition-transform duration-200 group-hover:translate-x-1.5" />
                </Button>
              </Magnetic>
              <span className="text-xs font-mono text-muted-foreground tabular-nums">
                <strong className="font-bold text-foreground">3</strong> setup steps · ~<strong className="font-bold text-foreground">60s</strong>
              </span>
            </AtmosphericLift>
          </div>

          <AtmosphericLift yOffset={18} duration={0.7} delay={0.2} className="hidden md:block md:col-span-5">
            <HeroTelemetrySignature
              goalTitle={activeScenario.goalTitle}
              flexLeft={flexLeft}
              completedCount={completedCount}
              missedDay={missedDay}
            />
          </AtmosphericLift>
        </div>
      </section>

      {/* -- PRODUCT SNEAK PEEK CONSOLE (LIVE INTERACTIVE TRAJECTORY) -- */}
      <section className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 md:px-8 py-4 sm:py-8">
        <div
          id="sneak-peek-frame"
          className="relative max-w-5xl mx-auto text-left"
        >
          {/* Hardware Frame with Liquid Frosted Glass and Monochromatic Specular Rim */}
          <MysteriousClipReveal direction="center-out" duration={0.9} delay={0.08} showLaserGlint={true} className="rounded-[20px]">
            <div className="relative isolate rounded-[20px] border border-foreground/15 dark:border-foreground/10 bg-card/85 backdrop-blur-xl shadow-elevated overflow-hidden kinetic-specular-box">
              {/* Top Bar HUD */}
              <div className="flex items-center justify-between px-3.5 sm:px-6 py-2.5 sm:py-3 border-b border-foreground/10 bg-muted/30 text-xs font-mono backdrop-blur-md">
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full bg-muted-foreground/40 border border-muted-foreground/50" />
                  <span className="size-2.5 rounded-full bg-muted-foreground/40 border border-muted-foreground/50" />
                  <span className="size-2.5 rounded-full bg-muted-foreground/40 border border-muted-foreground/50" />
                  <span className="ml-2 text-[12px] text-muted-foreground">
                    90-DAY GOAL PREVIEW
                  </span>
                </div>

                {/* Mode Badge */}
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-background/80 border border-border/80 text-[12px] text-muted-foreground backdrop-blur-sm shadow-xs whitespace-nowrap">
                    <span className={`size-1.5 rounded-full ${isPlayingWalkthrough && !shouldReduceMotion ? 'bg-foreground' : 'bg-muted-foreground'}`} />
                    <span>{isPlayingWalkthrough && !shouldReduceMotion ? 'Guided Tour' : 'Interactive'}</span>
                  </div>
                </div>
              </div>

              {/* Inner Workspace: Trajectory Left + Daily Anchor Right */}
              <div
                ref={consoleRef}
                className="p-3.5 sm:p-6 md:p-8 relative overflow-hidden isolate"
              >
                {/* Simulated Human Mouse Cursor */}
                <AnimatePresence>
                  {isPlayingWalkthrough && !shouldReduceMotion && (() => {
                    const isPillFlipped = Boolean(
                      consoleRef.current
                        ? simCursorPos.x > (consoleRef.current.clientWidth - 135) && simCursorPos.x > 120
                        : simCursorPos.x > 180
                    );

                    return (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{
                          opacity: 1,
                          scale: 1,
                          x: simCursorPos.x,
                          y: simCursorPos.y,
                        }}
                        exit={{ opacity: 0, scale: 0.8 }}
                        transition={{
                          x: { type: 'spring', damping: 24, stiffness: 160, mass: 0.6 },
                          y: { type: 'spring', damping: 24, stiffness: 160, mass: 0.6 },
                          opacity: { duration: 0.2 },
                        }}
                        style={{ left: 0, top: 0 }}
                        className="absolute pointer-events-none z-30 flex items-start"
                      >
                        <div className="relative -top-1 -left-1 shrink-0">
                          <motion.div
                            animate={{
                              scale: isClicking ? 0.82 : 1,
                              rotate: isClicking ? -16 : -10,
                            }}
                            transition={{ duration: 0.12 }}
                          >
                            <MousePointer className="size-5 text-foreground drop-shadow-[0_2px_6px_hsl(var(--background)/0.65)] fill-foreground stroke-background stroke-[1.5]" />
                          </motion.div>
                          {isClicking && (
                            <motion.div
                              initial={{ scale: 0.3, opacity: 1 }}
                              animate={{ scale: 2.2, opacity: 0 }}
                              transition={{ duration: 0.35, ease: 'easeOut' }}
                              className="absolute -top-1.5 -left-1.5 size-6 rounded-full border-2 border-foreground bg-foreground/25 pointer-events-none"
                            />
                          )}
                        </div>

                        {/* Contextual Action Pill */}
                        <AnimatePresence mode="wait">
                          {cursorLabel && (
                            <motion.div
                              key={cursorLabel}
                              initial={{ opacity: 0, scale: 0.8 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.8 }}
                              transition={{ duration: 0.15 }}
                              className={cn(
                                "absolute top-0 px-2.5 py-0.5 rounded-full bg-foreground text-background text-[12px] font-mono font-bold tracking-wider uppercase shadow-lg select-none whitespace-nowrap pointer-events-none",
                                isPillFlipped ? "right-full mr-2.5" : "left-full ml-2.5"
                              )}
                            >
                              {cursorLabel}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </motion.div>
                    );
                  })()}
                </AnimatePresence>

                {/* Status Header + Interactive Goal Switcher */}
                <div className="flex flex-col gap-3.5 pb-4 sm:pb-5 border-b border-foreground/10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Preview goal type">
                      {LANDING_SCENARIOS.map((scenario) => {
                        const selected = scenario.id === selectedScenarioId;
                        return (
                          <button
                            key={scenario.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              handleUserActivity();
                              setSelectedScenarioId(scenario.id);
                            }}
                            className={cn(
                              "min-h-[44px] px-3.5 py-2 rounded-[10px] text-[12px] font-mono transition-transform duration-100 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              selected
                                ? "bg-foreground text-background font-bold"
                                : "bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted",
                            )}
                          >
                            {scenario.chip}
                          </button>
                        );
                      })}
                    </div>

                    <span className="text-[12px] font-mono text-muted-foreground">
                      Try tapping tasks or testing a missed day
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Activity className="size-4 sm:size-5 text-foreground shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <span className="font-display font-bold text-xs sm:text-sm text-foreground uppercase tracking-tight block truncate">
                          Goal: {activeScenario.goalTitle}
                        </span>
                        <p className="hidden sm:block text-xs text-muted-foreground font-mono mt-0.5">
                          Day 42 of 90 · ±10% buffer protects your target finish
                        </p>
                      </div>
                    </div>

                    {/* Pace & Flex Readout */}
                    <div
                      ref={velocityBadgeRef}
                      className="flex items-center gap-3 bg-muted/40 border border-foreground/10 rounded-[12px] px-3 sm:px-3.5 py-1.5 backdrop-blur-md"
                    >
                      <div className="text-left sm:text-right">
                        <div className="text-[12px] text-muted-foreground font-mono uppercase tracking-wider">
                          Goal Pace
                        </div>
                        <div className="font-mono font-bold text-xs sm:text-base text-foreground flex items-center sm:justify-end gap-1.5 tabular-nums">
                          <span>
                            {missedDay
                              ? 'Flex absorbed'
                              : isAhead
                              ? `+${daysMargin}d`
                              : isInBuffer
                              ? 'On pace'
                              : 'Flex'}
                          </span>
                          <span className="text-[12px] px-2 py-0.5 rounded bg-primary text-primary-foreground font-bold whitespace-nowrap">
                            {missedDay
                              ? 'DATE HOLDS'
                              : isAhead
                              ? 'AHEAD'
                              : isInBuffer
                              ? 'ON TRACK'
                              : 'DATE HOLDS'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Main Console Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 mt-4 sm:mt-6 items-center">
                  {/* Left: Dynamic Trajectory Plane */}
                  <div className="lg:col-span-7 space-y-3 sm:space-y-4">
                    <div className="rounded-[12px] border border-foreground/10 bg-background/80 dark:bg-card/40 backdrop-blur-xl p-3 sm:p-4 shadow-inner kinetic-specular-box">
                      <div className="flex flex-wrap items-center justify-between text-[12px] font-mono text-muted-foreground mb-2 gap-2 tabular-nums">
                        <span className="flex items-center gap-1.5 text-foreground font-medium">
                          <span className="size-2 rounded-full bg-primary" />
                          Past Days → Projected Pace
                        </span>
                        <span className="flex items-center gap-1.5 text-primary font-medium">
                          <span className="size-2 rounded-sm bg-primary/25 border border-primary/50" />
                          9-Day Flex Zone
                        </span>
                        <span className="text-foreground font-semibold">Day 1 → Day 90</span>
                      </div>

                      {/* SVG Trajectory Canvas: Past Line is Fixed, Buffer is Fixed, Only Forward Curve Moves */}
                      <div ref={graphNodeRef} className="relative h-40 sm:h-52 w-full">
                        <svg
                          width={500}
                          height={210}
                          className="w-full h-full text-foreground aspect-[500/210]"
                          viewBox="0 0 500 210"
                          preserveAspectRatio="xMidYMid meet"
                        >
                          <defs>
                            <linearGradient id="monochromeBufferGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                              <stop offset="0%" stopColor="currentColor" stopOpacity={isDark ? 0.09 : 0.05} />
                              <stop offset="100%" stopColor="currentColor" stopOpacity={isDark ? 0.22 : 0.14} />
                            </linearGradient>
                            <filter id="monochromeGlow" x="-30%" y="-30%" width="160%" height="160%">
                              <feGaussianBlur stdDeviation="2.5" result="blur" />
                              <feMerge>
                                <feMergeNode in="blur" />
                                <feMergeNode in="SourceGraphic" />
                              </feMerge>
                            </filter>
                          </defs>

                          {/* Baseline & Target Horizon Guidelines */}
                          <line x1={startX} y1={startY} x2={endX} y2={startY} stroke="currentColor" strokeOpacity="0.08" strokeDasharray="3 3" />
                          <line x1={startX} y1={targetHorizonY} x2={endX} y2={targetHorizonY} stroke="currentColor" strokeOpacity="0.22" strokeDasharray="4 4" />
                          <text x={startX + 4} y={targetHorizonY - 6} textAnchor="start" fill="currentColor" opacity="0.6" fontSize="10" fontFamily="monospace">
                            90D TARGET
                          </text>

                          {/* Vertical Indicator: FIXED TODAY Milestone */}
                          <line x1={fixedTodayX} y1={24} x2={fixedTodayX} y2={186} stroke="currentColor" strokeOpacity="0.18" strokeDasharray="2 2" />
                          <text x={fixedTodayX} y={198} textAnchor="middle" fill="currentColor" fontSize="10" fontFamily="monospace" fontWeight="bold">
                            DAY 42 · TODAY
                          </text>

                          {/* Milestone Labels */}
                          <text x={startX} y={198} textAnchor="start" fill="currentColor" opacity="0.4" fontSize="10" fontFamily="monospace">
                            D1
                          </text>
                          <text x={125} y={198} textAnchor="middle" fill="currentColor" opacity="0.4" fontSize="10" fontFamily="monospace">
                            D21
                          </text>
                          <text x={345} y={198} textAnchor="middle" fill="currentColor" opacity="0.4" fontSize="10" fontFamily="monospace">
                            D66
                          </text>
                          <text x={endX} y={198} textAnchor="end" fill="currentColor" opacity="0.8" fontSize="10" fontFamily="monospace">
                            DAY 90
                          </text>

                          {/* 1. FIXED ±10% Buffer Cone */}
                          <path d={bufferPolygon} fill="hsl(var(--primary))" fillOpacity={isDark ? 0.16 : 0.12} />
                          <path d={bufferUpperPath} fill="none" stroke="hsl(var(--primary))" strokeWidth="1.2" strokeDasharray="2 2" strokeOpacity={isDark ? 0.6 : 0.55} />
                          <path d={bufferLowerPath} fill="none" stroke="hsl(var(--primary))" strokeWidth="1.2" strokeDasharray="2 2" strokeOpacity={isDark ? 0.6 : 0.55} />

                          {/* 2. FIXED Past Historical Line (D1 -> Today) */}
                          <path
                            d={historicalPath}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeOpacity="0.6"
                            strokeLinecap="round"
                          />

                          {/* Past History Nodes (Fixed) */}
                          <circle cx={startX} cy={startY} r="3" fill="currentColor" opacity="0.55" />
                          <circle cx={90} cy={160} r="2.5" fill="currentColor" opacity="0.55" />
                          <circle cx={150} cy={142} r="2.5" fill="currentColor" opacity="0.65" />

                          {/* 3. ONLY THE CURVED LINE AFTER TODAY MOVES DYNAMICALLY */}
                          <motion.path
                            d={projectedPath}
                            initial={{ d: projectedPath }}
                            animate={{ d: projectedPath }}
                            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                            fill="none"
                            stroke="hsl(var(--primary))"
                            strokeWidth="3"
                            strokeLinecap="round"
                          />

                          {/* TODAY Anchor Node (Fixed) */}
                          <circle
                            ref={todayCircleRef}
                            cx={fixedTodayX}
                            cy={fixedTodayY}
                            r="5.5"
                            fill="hsl(var(--primary))"
                          />
                          <circle
                            cx={fixedTodayX}
                            cy={fixedTodayY}
                            r="9"
                            fill="none"
                            stroke="hsl(var(--primary))"
                            strokeWidth="1.2"
                            strokeOpacity="0.45"
                            vectorEffect="non-scaling-stroke"
                          />

                          {/* Flex Dip Marker when testing a missed day */}
                          {missedDay && (
                            <g>
                              <circle
                                cx={fixedTodayX + 38}
                                cy={fixedTodayY + 4}
                                r="5"
                                fill="hsl(var(--background))"
                                stroke="hsl(var(--destructive))"
                                strokeWidth="2.2"
                                vectorEffect="non-scaling-stroke"
                              />
                              <text
                                x={fixedTodayX + 38}
                                y={fixedTodayY + 24}
                                textAnchor="middle"
                                fill="hsl(var(--destructive))"
                                fontSize="9.5"
                                fontFamily="monospace"
                                fontWeight="bold"
                              >
                                1 FLEX USED
                              </text>
                            </g>
                          )}

                          {/* Dynamic Forward Projected Goal Node at Day 90 */}
                          <motion.circle
                            cx={endX}
                            cy={projectedEndY}
                            initial={{ cy: projectedEndY }}
                            animate={{ cy: projectedEndY }}
                            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                            r="5.5"
                            fill="hsl(var(--primary))"
                          />
                        </svg>

                        {/* Embedded Status Pill */}
                        <div className="absolute right-2 top-2 px-2.5 py-1 rounded-md bg-card/90 border border-primary/25 text-[12px] font-mono text-primary font-semibold backdrop-blur-md shadow-card tabular-nums whitespace-nowrap">
                          {missedDay
                            ? 'Flex used · Day 90 holds'
                            : isAhead
                            ? `${daysMargin}d ahead of Day 90`
                            : isInBuffer
                            ? 'On pace for Day 90'
                            : '1 flex day used · goal holds'}
                        </div>
                      </div>
                    </div>

                    {/* Strip Under Graph */}
                    <div className="grid grid-cols-3 gap-3 p-2.5 sm:p-3 rounded-[12px] border border-foreground/10 bg-background/60 dark:bg-card/30 backdrop-blur-md text-center tabular-nums">
                      <div>
                        <span className="text-[12px] font-mono text-muted-foreground uppercase">
                          <span className="hidden sm:inline">Projected </span>Finish
                        </span>
                        <p className="font-mono font-bold text-xs sm:text-sm mt-0.5 text-foreground">
                          {missedDay ? 'Day 90 Holds' : isAhead ? `${daysMargin}d Early` : isInBuffer ? 'Day 90' : 'Holds Date'}
                        </p>
                      </div>
                      <div className="px-1">
                        <span className="text-[12px] font-mono text-muted-foreground uppercase">
                          Flex<span className="hidden sm:inline"> Days</span>
                        </span>
                        <p className="font-mono font-bold text-xs sm:text-sm text-foreground mt-0.5">
                          {flexLeft} of {PRO_FLEX_DAYS} left
                        </p>
                      </div>
                      <div>
                        <span className="text-[12px] font-mono text-muted-foreground uppercase">
                          <span className="hidden sm:inline">Done </span>Today
                        </span>
                        <p className="font-mono font-bold text-xs sm:text-sm text-foreground mt-0.5">
                          {completedCount} of 3
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Right: Tactile Daily Anchor Console */}
                  <div className="lg:col-span-5 flex flex-col justify-center space-y-3">
                    <div className="p-3.5 sm:p-4 rounded-[20px] border border-foreground/10 bg-card/80 backdrop-blur-xl shadow-card kinetic-specular-box">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 sm:pb-3 border-b border-border/50">
                        <div className="flex items-center gap-2 min-w-0">
                          <Target className="size-4 text-foreground shrink-0" />
                          <span className="font-display font-semibold text-xs text-foreground tracking-wide uppercase truncate">
                            TODAY&apos;S PLAN
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            ref={missBtnRef}
                            type="button"
                            aria-pressed={missedDay}
                            data-cuelume-press="toggle"
                            data-cuelume-hover="tick"
                            onClick={() => {
                              handleUserActivity();
                              setMissedDay((v) => !v);
                            }}
                            className={cn(
                              "min-h-[44px] text-[12px] font-mono flex items-center justify-center gap-1.5 px-3 rounded-[12px] border transition-transform duration-100 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              activePressedTarget === 'miss' && 'scale-95',
                              missedDay
                                ? "bg-foreground text-background border-foreground font-semibold"
                                : "bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted border-border/70",
                            )}
                            title="Simulate what happens when you miss a day"
                          >
                            <CalendarOff className="size-3.5 shrink-0" aria-hidden="true" />
                            <span>{missedDay ? 'Missed Day On' : 'Test a Miss'}</span>
                          </button>
                          <button
                            ref={resetBtnRef}
                            type="button"
                            data-cuelume-press="toggle"
                            data-cuelume-hover="tick"
                            onClick={() => {
                              handleUserActivity();
                              setMissedDay(false);
                              setFocusDone(false);
                              setRoutine1Done(false);
                              setRoutine2Done(false);
                            }}
                            className={`min-h-[44px] min-w-[44px] text-[12px] font-mono text-muted-foreground hover:text-foreground flex items-center justify-center gap-1.5 px-3 rounded-[12px] bg-muted/60 hover:bg-muted transition-[transform,color,background-color] cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                              activePressedTarget === 'reset' ? 'scale-95 bg-muted text-foreground' : ''
                            }`}
                            title="Reset daily items"
                          >
                            <RotateCcw className="size-3.5" />
                            Reset
                          </button>
                        </div>
                      </div>

                      {/* Primary Focus Card & Routines in Telemetry Stagger */}
                      <TelemetryStaggerContainer staggerDelay={0.08} className="space-y-2 mt-2.5 sm:mt-3">
                        <TelemetryStaggerItem>
                          <div
                            role="button"
                            tabIndex={0}
                            data-cuelume-press="press"
                            data-cuelume-release="release"
                            data-cuelume-hover="tick"
                            onClick={() => {
                              handleUserActivity();
                              setFocusDone(!focusDone);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleUserActivity();
                                setFocusDone(!focusDone);
                              }
                            }}
                            className={`p-3 sm:p-3.5 rounded-[12px] border transition-[transform,background-color,border-color] duration-150 cursor-pointer select-none active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                              activePressedTarget === 'focus' ? 'scale-[0.96] ring-1 ring-foreground/30 shadow-xs' : ''
                            } ${
                              focusDone
                                ? 'border-foreground/40 bg-muted/60 shadow-xs'
                                : 'border-border/80 bg-background/90 hover:border-foreground/30'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <div
                                ref={focusBoxRef}
                                className={`size-6 rounded-lg border flex items-center justify-center transition-colors mt-0.5 shrink-0 ${
                                  focusDone
                                    ? 'bg-primary border-primary text-primary-foreground'
                                    : 'border-border bg-background/80 text-transparent'
                                }`}
                              >
                                <Check className="size-3.5 stroke-[3]" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[12px] font-mono font-semibold uppercase tracking-wider text-foreground">
                                    PRIMARY FOCUS
                                  </span>
                                  <span className="text-[12px] font-mono px-2 py-0.5 rounded bg-muted text-foreground border border-border whitespace-nowrap tabular-nums">
                                    Carries Today
                                  </span>
                                </div>
                                <p
                                  className={`text-[13px] sm:text-sm font-medium mt-1 leading-snug transition-colors ${
                                    focusDone ? 'line-through text-muted-foreground' : 'text-foreground font-semibold'
                                  }`}
                                >
                                  {activeScenario.focusTitle}
                                </p>
                              </div>
                            </div>
                          </div>
                        </TelemetryStaggerItem>

                        <TelemetryStaggerItem>
                          <div
                            role="button"
                            tabIndex={0}
                            data-cuelume-press="press"
                            data-cuelume-release="release"
                            data-cuelume-hover="tick"
                            onClick={() => {
                              handleUserActivity();
                              setRoutine1Done(!routine1Done);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleUserActivity();
                                setRoutine1Done(!routine1Done);
                              }
                            }}
                            className={`p-2.5 rounded-[12px] border transition-[transform,background-color,border-color] duration-150 cursor-pointer select-none active:scale-[0.96] flex items-center justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                              activePressedTarget === 'routine1' ? 'scale-[0.96] ring-1 ring-foreground/30 shadow-xs' : ''
                            } ${
                              routine1Done
                                ? 'border-border/80 bg-muted/40'
                                : 'border-border/60 bg-background/90 hover:border-border'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                ref={routine1BoxRef}
                                className={`size-4 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                                  routine1Done
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-border bg-background'
                                }`}
                              >
                                {routine1Done && <Check className="size-2.5 stroke-[3]" />}
                              </div>
                              <span
                                className={`text-[13px] truncate transition-colors ${
                                  routine1Done ? 'text-muted-foreground line-through' : 'text-foreground'
                                }`}
                              >
                                {activeScenario.routine1}
                              </span>
                            </div>
                            <span className="text-[12px] font-mono text-muted-foreground shrink-0 ml-2 whitespace-nowrap tabular-nums">
                              {activeScenario.routine1Duration}
                            </span>
                          </div>
                        </TelemetryStaggerItem>

                        <TelemetryStaggerItem>
                          <div
                            role="button"
                            tabIndex={0}
                            data-cuelume-press="press"
                            data-cuelume-release="release"
                            data-cuelume-hover="tick"
                            onClick={() => {
                              handleUserActivity();
                              setRoutine2Done(!routine2Done);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleUserActivity();
                                setRoutine2Done(!routine2Done);
                              }
                            }}
                            className={`p-2.5 rounded-[12px] border transition-[transform,background-color,border-color] duration-150 cursor-pointer select-none active:scale-[0.96] flex items-center justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                              activePressedTarget === 'routine2' ? 'scale-[0.96] ring-1 ring-foreground/30 shadow-xs' : ''
                            } ${
                              routine2Done
                                ? 'border-border/80 bg-muted/40'
                                : 'border-border/60 bg-background/90 hover:border-border'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                ref={routine2BoxRef}
                                className={`size-4 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                                  routine2Done
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-border bg-background'
                                }`}
                              >
                                {routine2Done && <Check className="size-2.5 stroke-[3]" />}
                              </div>
                              <span
                                className={`text-[13px] truncate transition-colors ${
                                  routine2Done ? 'text-muted-foreground line-through' : 'text-foreground'
                                }`}
                              >
                                {activeScenario.routine2}
                              </span>
                            </div>
                            <span className="text-[12px] font-mono text-muted-foreground shrink-0 ml-2 whitespace-nowrap tabular-nums">
                              {activeScenario.routine2Duration}
                            </span>
                          </div>
                        </TelemetryStaggerItem>
                      </TelemetryStaggerContainer>

                      {/* Execution Bar */}
                      <div className="mt-3 pt-2.5 sm:pt-3 border-t border-border/40">
                        <div className="flex justify-between items-center gap-2 text-[12px] font-mono mb-1.5 tabular-nums">
                          <span className="text-muted-foreground shrink-0">Today</span>
                          <span className="font-bold text-foreground truncate">
                            {completedCount === 3
                              ? '3/3 done · Ahead of pace'
                              : completedCount === 2
                              ? '2/3 done · Pace holds'
                              : completedCount === 1
                              ? '1/3 done · On track'
                              : '0/3 done · Flex holds'}
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full w-full origin-left bg-primary transition-transform duration-300 rounded-full"
                            style={{ transform: `scaleX(${completedCount / 3})` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Bar: Timeline Scrubber */}
              <div className="flex items-center justify-between px-3.5 sm:px-6 py-2 sm:py-2.5 border-t border-foreground/10 bg-muted/30 text-xs font-mono backdrop-blur-md tabular-nums">
                <div className="flex items-center gap-2 sm:gap-3">
                  <span className="relative flex size-2">
                    <span className={`absolute inline-flex h-full w-full rounded-full ${isPlayingWalkthrough && !shouldReduceMotion ? 'animate-kinetic-beacon bg-foreground' : 'bg-muted-foreground opacity-50'}`} />
                    <span className={`relative inline-flex size-2 rounded-full ${isPlayingWalkthrough && !shouldReduceMotion ? 'bg-foreground' : 'bg-muted-foreground'}`} />
                  </span>
                  <span className="text-[12px] text-muted-foreground whitespace-nowrap">
                    00:{videoElapsedSec.toString().padStart(2, '0')} / 00:16
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-1 max-w-xs mx-3 sm:mx-6">
                  <div className="h-1 w-full bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full w-full origin-left bg-foreground transition-transform duration-300"
                      style={{ transform: `scaleX(${videoElapsedSec / 16})` }}
                    />
                  </div>
                </div>

                <div className="flex items-center">
                  <span className="text-[12px] font-mono text-muted-foreground hidden sm:inline">
                    {shouldReduceMotion ? 'Tap any card to interact' : isPlayingWalkthrough ? 'Tap any card to interact' : 'Resumes automatically in 4s'}
                  </span>
                  <span className="text-[12px] font-mono text-muted-foreground sm:hidden">
                    {shouldReduceMotion ? 'Tap to test' : isPlayingWalkthrough ? 'Tap to test' : 'Auto-resumes'}
                  </span>
                </div>
              </div>
            </div>
          </MysteriousClipReveal>
        </div>
      </section>

      {/* -- SECTION: WHO IT'S FOR & REAL CUSTOMER FRICTIONS -- */}
      <section className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 md:px-8 py-12 sm:py-16">
        <div className="text-left max-w-2xl mb-8 sm:mb-12">
          <MysteriousClipReveal direction="horizontal" duration={0.8} showLaserGlint={true}>
            <h2 className="font-display font-bold text-2xl sm:text-4xl text-foreground tracking-tight text-left">
              Broken streaks erase weeks by Week 3
            </h2>
          </MysteriousClipReveal>
          <p className="text-[13px] sm:text-sm text-muted-foreground mt-2 leading-snug text-left">
            <strong className="font-semibold text-foreground tabular-nums">1</strong> off-day,{' '}
            <strong className="font-semibold text-foreground tabular-nums">15</strong> overdue tasks, and paywalled sync end most apps fast.
          </p>
        </div>

        <TelemetryStaggerContainer staggerDelay={0.08} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
          <TelemetryStaggerItem>
            <div className="p-4 sm:p-5 rounded-[20px] border border-foreground/15 dark:border-foreground/10 bg-card/60 backdrop-blur-xl shadow-card kinetic-specular-box flex flex-col justify-between gap-3 h-full">
              <div className="flex items-start gap-3">
                <RotateCcw className="size-4 text-primary shrink-0 mt-1" aria-hidden="true" />
                <div>
                  <h3 className="font-display font-semibold text-sm sm:text-base text-foreground">
                    <span className="tabular-nums">1</span> sick day wipes weeks back to{' '}
                    <span className="tabular-nums text-destructive">Day 0</span>
                  </h3>
                  <p className="text-[13px] text-muted-foreground mt-1 leading-snug">
                    <strong className="font-semibold text-foreground tabular-nums">±10%</strong> flex days absorb travel or flu so completed work stays counted.
                  </p>
                </div>
              </div>
              <div className="pt-2 border-t border-border/60 flex items-center justify-between text-[11px] font-mono tabular-nums text-muted-foreground" aria-hidden="true">
                <span className="text-destructive">● ● ✕ → 0</span>
                <span className="text-primary font-semibold">● ● ~ ● D90</span>
              </div>
            </div>
          </TelemetryStaggerItem>

          <TelemetryStaggerItem>
            <div className="p-4 sm:p-5 rounded-[20px] border border-foreground/15 dark:border-foreground/10 bg-card/60 backdrop-blur-xl shadow-card kinetic-specular-box flex flex-col justify-between gap-3 h-full">
              <div className="flex items-start gap-3">
                <Layers className="size-4 text-primary shrink-0 mt-1" aria-hidden="true" />
                <div>
                  <h3 className="font-display font-semibold text-sm sm:text-base text-foreground">
                    <span className="tabular-nums">15</span> daily boxes create guilt by Day{' '}
                    <span className="tabular-nums">14</span>
                  </h3>
                  <p className="text-[13px] text-muted-foreground mt-1 leading-snug">
                    Hard caps lock today at <strong className="font-semibold text-foreground tabular-nums">1</strong> main focus and{' '}
                    <strong className="font-semibold text-foreground tabular-nums">up to 5</strong> routines.
                  </p>
                </div>
              </div>
              <div className="pt-2 border-t border-border/60 flex items-center justify-between text-[11px] font-mono tabular-nums text-muted-foreground" aria-hidden="true">
                <div className="flex items-center gap-1">
                  <span className="w-4 h-2 rounded-full bg-primary" />
                  <span className="size-2 rounded-[2px] bg-primary/70" />
                  <span className="size-2 rounded-[2px] bg-primary/50" />
                  <span className="size-2 rounded-[2px] bg-primary/35" />
                  <span className="size-2 rounded-[2px] bg-primary/20" />
                </div>
                <span className="text-primary font-semibold">1 + 5 CAP</span>
              </div>
            </div>
          </TelemetryStaggerItem>

          <TelemetryStaggerItem>
            <div className="p-4 sm:p-5 rounded-[20px] border border-foreground/15 dark:border-foreground/10 bg-card/60 backdrop-blur-xl shadow-card kinetic-specular-box flex flex-col justify-between gap-3 h-full">
              <div className="flex items-start gap-3">
                <TrendingUp className="size-4 text-primary shrink-0 mt-1" aria-hidden="true" />
                <div>
                  <h3 className="font-display font-semibold text-sm sm:text-base text-foreground">
                    Endless chains show no finish date
                  </h3>
                  <p className="text-[13px] text-muted-foreground mt-1 leading-snug">
                    See live whether today&apos;s pace hits your{' '}
                    <strong className="font-semibold text-foreground tabular-nums">30-</strong> or{' '}
                    <strong className="font-semibold text-foreground tabular-nums">90-day</strong> deadline.
                  </p>
                </div>
              </div>
              <div className="pt-2 border-t border-border/60 flex items-center gap-2 text-[11px] font-mono tabular-nums" aria-hidden="true">
                <span className="text-muted-foreground">D1</span>
                <span className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden flex">
                  <span className="w-1/2 h-full bg-primary rounded-full" />
                </span>
                <span className="text-primary font-semibold">D90</span>
              </div>
            </div>
          </TelemetryStaggerItem>

          <TelemetryStaggerItem>
            <div className="p-4 sm:p-5 rounded-[20px] border border-foreground/15 dark:border-foreground/10 bg-card/60 backdrop-blur-xl shadow-card kinetic-specular-box flex flex-col justify-between gap-3 h-full">
              <div className="flex items-start gap-3">
                <ShieldCheck className="size-4 text-primary shrink-0 mt-1" aria-hidden="true" />
                <div>
                  <h3 className="font-display font-semibold text-sm sm:text-base text-foreground">
                    Cloud sync &amp; export without paywalls
                  </h3>
                  <p className="text-[13px] text-muted-foreground mt-1 leading-snug">
                    Free sync, <strong className="font-semibold text-foreground tabular-nums">1-tap</strong> JSON export, offline logs, and Android widgets.
                  </p>
                </div>
              </div>
              <div className="pt-2 border-t border-border/60 flex items-center justify-between text-[11px] font-mono tabular-nums text-muted-foreground" aria-hidden="true">
                <span>OFFLINE → SYNC</span>
                <span className="text-primary font-semibold">1-TAP JSON</span>
              </div>
            </div>
          </TelemetryStaggerItem>
        </TelemetryStaggerContainer>

        {/* Unboxed Fit Filter Strip (Matches Rule 8 minimalism) */}
        <div className="mt-8 border-y border-border/70 divide-y sm:divide-y-0 sm:divide-x divide-border/70 grid grid-cols-1 sm:grid-cols-2">
          <div className="py-4 sm:pr-6">
            <h3 className="text-[13px] font-display font-bold text-foreground">
              Made for
            </h3>
            <p className="text-[13px] text-muted-foreground mt-1 leading-snug">
              Restarters burned by streaks, exam preppers, and builders finishing{' '}
              <strong className="font-semibold text-foreground tabular-nums">1</strong> clear{' '}
              <strong className="font-semibold text-foreground tabular-nums">30–90d</strong> outcome.
            </p>
          </div>
          <div className="py-4 sm:pl-6">
            <h3 className="text-[13px] font-display font-bold text-muted-foreground">
              Left out
            </h3>
            <p className="text-[13px] text-muted-foreground mt-1 leading-snug">
              <strong className="font-semibold text-foreground tabular-nums">0</strong> streak flames,{' '}
              <strong className="font-semibold text-foreground tabular-nums">0</strong> XP pets,{' '}
              <strong className="font-semibold text-foreground tabular-nums">0</strong> social feeds, and{' '}
              <strong className="font-semibold text-foreground tabular-nums">0</strong> AI filler.
            </p>
          </div>
        </div>
      </section>

      {/* -- SECTION: UNLIKE THE ALTERNATIVE (STREAK APPS VS. KINETIC) -- */}
      <section className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 md:px-8 py-10 sm:py-16">
        <div className="text-left max-w-2xl mb-8 sm:mb-12">
          <MysteriousClipReveal direction="horizontal" duration={0.8} showLaserGlint={true}>
            <h2 className="font-display font-bold text-2xl sm:text-4xl text-foreground tracking-tight text-left">
              Finish dates beat unbroken streaks
            </h2>
          </MysteriousClipReveal>
        </div>

        <TelemetryStaggerContainer staggerDelay={0.1} className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {/* Fragile Streak Card */}
          <TelemetryStaggerItem>
            <div className="rounded-[20px] border border-border/80 bg-card/50 dark:bg-card/30 p-5 sm:p-6 backdrop-blur-xl shadow-card kinetic-specular-box relative h-full flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-[12px] font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border">
                    STREAK TRACKERS
                  </span>
                  <span className="text-xs font-mono text-muted-foreground font-semibold">
                    All or Nothing
                  </span>
                </div>
                <h3 className="font-display font-bold text-lg text-foreground mb-3">
                  <span className="tabular-nums">1</span> Missed Day = <span className="tabular-nums">Day 0</span>
                </h3>

                {/* Visual Timeline Diagram */}
                <div className="border-y border-border/60 py-2.5 font-mono text-[12px] mb-4 space-y-2 tabular-nums">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span className="flex items-center gap-1"><CheckCircle2 className="size-3 text-foreground" /> D1</span>
                    <span>→</span>
                    <span className="flex items-center gap-1"><CheckCircle2 className="size-3 text-foreground" /> D2</span>
                    <span>→</span>
                    <span className="flex items-center gap-1"><CheckCircle2 className="size-3 text-foreground" /> D3</span>
                    <span>→</span>
                    <span className="flex items-center gap-1 text-destructive font-bold"><XCircle className="size-3 text-destructive" /> MISS</span>
                    <span>→</span>
                    <span className="text-destructive font-bold">RESET (0)</span>
                  </div>
                </div>
              </div>

              <p className="text-[13px] text-muted-foreground leading-snug mt-2">
                <strong className="font-semibold text-foreground tabular-nums">1</strong> off-day erases weeks and triggers full abandonment.
              </p>
            </div>
          </TelemetryStaggerItem>

          {/* Protected Trajectory Card (Kinetic) */}
          <TelemetryStaggerItem>
            <div className="rounded-[20px] border border-primary/30 bg-card/85 dark:bg-card/60 p-5 sm:p-6 backdrop-blur-xl shadow-elevated kinetic-specular-box relative h-full flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-[12px] font-mono px-2 py-0.5 rounded bg-primary text-primary-foreground font-bold">
                    KINETIC
                  </span>
                  <span className="text-xs font-mono text-primary font-semibold tabular-nums">
                    9 Flex Days / 90 Days
                  </span>
                </div>
                <h3 className="font-display font-bold text-lg text-foreground mb-3">
                  <span className="tabular-nums">9</span> Flex Days Protect <span className="tabular-nums">Day 90</span>
                </h3>

                {/* Visual Timeline Diagram */}
                <div className="border-y border-primary/25 py-2.5 font-mono text-[12px] mb-4 space-y-2 tabular-nums">
                  <div className="flex items-center justify-between text-foreground">
                    <span className="flex items-center gap-1"><CheckCircle2 className="size-3 text-primary" /> D1</span>
                    <span className="text-muted-foreground">→</span>
                    <span className="flex items-center gap-1"><CheckCircle2 className="size-3 text-primary" /> D2</span>
                    <span className="text-muted-foreground">→</span>
                    <span className="flex items-center gap-1"><CheckCircle2 className="size-3 text-primary" /> D3</span>
                    <span className="text-muted-foreground">→</span>
                    <span className="flex items-center gap-1 font-bold text-primary"><Zap className="size-3 text-primary" /> FLEX</span>
                    <span className="text-muted-foreground">→</span>
                    <span className="text-primary font-bold">FINISHES D90</span>
                  </div>
                </div>
              </div>

              <p className="text-[13px] text-muted-foreground leading-snug mt-2">
                <strong className="font-semibold text-foreground tabular-nums">9</strong> flex days per{' '}
                <strong className="font-semibold text-foreground tabular-nums">90</strong> days absorb misses so completed days still count.
              </p>
            </div>
          </TelemetryStaggerItem>
        </TelemetryStaggerContainer>
      </section>

      {/* -- SECTION: THE THREE RULES ("1 FOCUS. 5 ROUTINES. 10% FLEX.") -- */}
      <section id="pillars-section" className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 md:px-8 py-12 sm:py-20 md:py-24">
        <div className="text-left max-w-2xl mb-8 sm:mb-12">
          <MysteriousClipReveal direction="horizontal" duration={0.8} showLaserGlint={true}>
            <h2 className="font-display font-bold text-2xl sm:text-4xl text-foreground tracking-tight text-left">
              Three rules keep you finishing
            </h2>
          </MysteriousClipReveal>
        </div>

        {/* The Three Steps: Fade + Lift & Staggered Entrance */}
        <TelemetryStaggerContainer staggerDelay={0.09} className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-stretch isolate">
          {principles.map((p, index) => {
            const isHovered = isDesktop && hoveredStep === index;
            const isOtherHovered = isDesktop && hoveredStep !== null && hoveredStep !== index;

            return (
              <motion.div
                key={p.step}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{
                  duration: 0.5,
                  delay: index * 0.08,
                  ease: [0.16, 1, 0.3, 1],
                }}
                onMouseEnter={() => isDesktop && setHoveredStep(index)}
                onMouseLeave={() => isDesktop && setHoveredStep(null)}
                className={cn(
                  "group relative isolate rounded-[20px] border p-5 sm:p-6 backdrop-blur-md flex flex-col justify-between kinetic-specular-box overflow-hidden",
                  "transition-[transform,background-color,border-color,opacity] duration-300 ease-out",
                  "w-full min-h-[260px]",
                  isDesktop && (
                    isHovered
                      ? "border-foreground/30 dark:border-foreground/20 shadow-elevated bg-card/95 z-10 scale-[1.015]"
                      : isOtherHovered
                      ? "border-foreground/10 bg-card/55 opacity-75 scale-[0.99]"
                      : "border-foreground/10 bg-card/70 shadow-card scale-100"
                  )
                )}
              >
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-foreground/20 to-transparent group-hover:via-foreground/50 transition-colors pointer-events-none" />

                <div>
                  <div className="flex items-center justify-between mb-3 sm:mb-4">
                    <span
                      className={cn(
                        "font-mono font-bold text-2xl sm:text-3xl transition-[transform,color] duration-300 ease-out origin-left tabular-nums text-primary",
                        isHovered ? "scale-105" : isOtherHovered ? "scale-95 opacity-75" : "scale-100"
                      )}
                    >
                      {p.step}
                    </span>
                    <span className="text-[12px] font-mono px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/25 font-semibold whitespace-nowrap transition-colors duration-200">
                      {p.rule}
                    </span>
                  </div>

                  <h3
                    className={cn(
                      "font-display font-bold text-base sm:text-lg text-foreground mb-3 leading-snug transition-transform duration-300 ease-out origin-left",
                      isHovered ? "scale-[1.01]" : "scale-100"
                    )}
                  >
                    {p.title}
                  </h3>

                  <div className="space-y-2 text-[13px] sm:text-sm text-muted-foreground leading-relaxed">
                    <p>{p.what}</p>
                    <p className="text-[12px] sm:text-[13px] text-foreground/85 font-medium">{p.why}</p>
                  </div>
                </div>

                {/* Unboxed Brand Micro-Visual Footer Inside Pillar */}
                <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between" aria-hidden="true">
                  {index === 0 && (
                    <>
                      <div className="flex items-center gap-1.5">
                        <span className="w-6 h-2 rounded-full bg-primary" />
                        <span className="size-1.5 rounded-full bg-muted-foreground/30" />
                        <span className="size-1.5 rounded-full bg-muted-foreground/30" />
                      </div>
                      <span className="text-[11px] font-mono text-primary font-semibold">1 PRIMARY</span>
                    </>
                  )}
                  {index === 1 && (
                    <>
                      <div className="flex items-center gap-1">
                        <span className="size-2.5 rounded-[3px] bg-primary" />
                        <span className="size-2.5 rounded-[3px] bg-primary/75" />
                        <span className="size-2.5 rounded-[3px] bg-primary/50" />
                        <span className="size-2.5 rounded-[3px] bg-primary/30" />
                        <span className="size-2.5 rounded-[3px] bg-muted border border-border" />
                      </div>
                      <span className="text-[11px] font-mono text-primary font-semibold">5 SLOTS MAX</span>
                    </>
                  )}
                  {index === 2 && (
                    <>
                      <svg viewBox="0 0 64 20" className="w-16 h-5">
                        <path d="M 4 14 Q 32 7 60 3 L 60 13 Q 32 14 4 16 Z" fill="hsl(var(--primary))" fillOpacity="0.22" />
                        <path d="M 4 15 Q 32 11 60 8" fill="none" stroke="hsl(var(--primary))" strokeWidth="2" strokeLinecap="round" />
                      </svg>
                      <span className="text-[11px] font-mono text-primary font-semibold">±10% CONE</span>
                    </>
                  )}
                </div>
              </motion.div>
            );
          })}
        </TelemetryStaggerContainer>
      </section>

      {/* -- SECTION: HOW IT WORKS (4-STAGE INTERACTIVE WORKFLOW) -- */}
      <PinAndTransformWorkflow />

      {/* -- SIDE-BY-SIDE ARCHITECTURAL COMPARISON -- */}
      <ComparisonTable onSelectPlan={() => navigate('/onboarding')} />

      {/* -- HONEST GUARANTEES & PRICING CLARITY (NO RANSOM, NO CARD WALL) -- */}
      <section className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 md:px-8 py-12 sm:py-16 text-left">
        <AtmosphericLift yOffset={24} duration={0.7}>
          <div className="py-2">
            <MysteriousClipReveal direction="horizontal" duration={0.8} showLaserGlint={true} className="mb-2 -mx-4 px-4">
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-foreground text-left">
                No ransom. No card required.
              </h2>
            </MysteriousClipReveal>
            <p className="text-[13px] sm:text-base text-muted-foreground leading-snug mt-2 max-w-2xl">
              Own your logs from Day <strong className="font-semibold text-foreground tabular-nums">1</strong>—never trapped behind a paywall.
            </p>

            <div className="mt-6 border-y border-border/80 divide-y divide-border/80">
              <div className="py-4 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                <span className="font-display font-semibold text-sm sm:text-base text-foreground">
                  <span className="tabular-nums">{FREE_HORIZON_DAYS}-day</span> free core
                </span>
                <span className="text-[13px] text-muted-foreground font-mono sm:text-right tabular-nums">
                  <strong className="font-semibold text-foreground">1</strong> Focus +{' '}
                  <strong className="font-semibold text-foreground">5</strong> Routines ·{' '}
                  <strong className="font-semibold text-foreground">{FREE_FLEX_DAYS}</strong> flex · Free cloud sync &amp; JSON export
                </span>
              </div>

              <div className="py-4 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                <span className="font-display font-semibold text-sm sm:text-base text-foreground">
                  <span className="tabular-nums">{REVERSE_TRIAL_DAYS}-day</span> zero-card preview
                </span>
                <span className="text-[13px] text-muted-foreground font-mono sm:text-right tabular-nums">
                  {BILLING_LIVE
                    ? `${PRO_HORIZON_DAYS}d goals (${PRO_FLEX_DAYS} flex) & Guide shifts free for ${REVERSE_TRIAL_DAYS} days`
                    : `Free in Early Access · Planned Pro: ${regionalPricing.annual.displayPrice}/yr (${regionalPricing.annual.perMonthEquivalent ?? regionalPricing.monthly.displayPrice + '/mo'}) or ${regionalPricing.lifetime.displayPrice} once`}
                </span>
              </div>

              <div className="py-4 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                <span className="font-display font-semibold text-sm sm:text-base text-foreground">
                  <span className="tabular-nums">2-tap</span> cancel &amp; clean deletion
                </span>
                <span className="text-[13px] text-muted-foreground font-mono sm:text-right tabular-nums">
                  Web + Android widgets · <strong className="font-semibold text-foreground">5s</strong> undo · iOS planned
                </span>
              </div>
            </div>
          </div>
        </AtmosphericLift>
      </section>

      {/* -- FINAL CALL TO ACTION (LEFT-ANCHORED FOR F-PATTERN) -- */}
      <section className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 md:px-8 py-12 sm:py-20 md:py-24 text-left">
        <div className="relative isolate rounded-[20px] p-6 sm:p-10 md:p-12 border border-foreground/15 dark:border-foreground/10 bg-card/80 backdrop-blur-xl shadow-elevated overflow-hidden kinetic-specular-box">
          <div className="relative z-10 max-w-2xl">
            <h2 className="font-display font-bold text-2xl sm:text-4xl text-foreground leading-tight text-balance">
              Finish your next {FREE_HORIZON_DAYS}- or {PRO_HORIZON_DAYS}-day goal.
            </h2>

            <ul className="mt-4 mb-6 space-y-1.5 text-sm sm:text-[15px] text-muted-foreground">
              <li className="flex items-baseline gap-2.5">
                <span className="font-mono font-bold text-foreground select-none" aria-hidden="true">·</span>
                <span>
                  <strong className="font-bold text-foreground tabular-nums">3</strong> setup steps (~<strong className="font-bold text-foreground tabular-nums">60s</strong>)
                </span>
              </li>
              <li className="flex items-baseline gap-2.5">
                <span className="font-mono font-bold text-foreground select-none" aria-hidden="true">·</span>
                <span>
                  <strong className="font-bold text-foreground tabular-nums">{FREE_FLEX_DAYS}–{PRO_FLEX_DAYS}</strong> flex days keep your finish date safe
                </span>
              </li>
              <li className="flex items-baseline gap-2.5">
                <span className="font-mono font-bold text-foreground select-none" aria-hidden="true">·</span>
                <span>
                  <strong className="font-bold text-foreground tabular-nums">0</strong> card required · Cloud sync &amp; JSON included
                </span>
              </li>
            </ul>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <Magnetic>
                <Button
                  variant="default"
                  data-cuelume-press="press"
                  data-cuelume-release="release"
                  data-cuelume-hover="tick"
                  onClick={() => navigate('/onboarding')}
                  className="w-full sm:w-auto min-h-[44px] h-11 sm:h-12 px-8 font-display text-xs sm:text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-primary active:scale-[0.96] rounded-[12px] group transition-transform whitespace-nowrap"
                >
                  <span>Start My Goal Free</span>
                  <ArrowRight className="size-4 ml-2 transition-transform duration-200 group-hover:translate-x-1.5" />
                </Button>
              </Magnetic>
            </div>
          </div>
        </div>
      </section>

      {/* -- MINIMALIST FOOTER -- */}
      <footer className="relative z-10 border-t border-border/50 py-10 bg-background/80 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 md:px-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <SystemLogo size={26} />
            <span className="font-display font-semibold text-sm text-foreground">
              Kinetic
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center md:justify-end gap-4 sm:gap-5 text-xs font-mono text-muted-foreground">
            <button
              type="button"
              onClick={() => navigate('/auth?mode=signin')}
              className="hover:text-foreground transition-colors min-h-[44px] px-1 rounded-md font-medium cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => navigate('/privacy')}
              className="hover:text-foreground transition-colors min-h-[44px] px-1 rounded-md font-medium cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => navigate('/terms')}
              className="hover:text-foreground transition-colors min-h-[44px] px-1 rounded-md font-medium cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => navigate('/cookies')}
              className="hover:text-foreground transition-colors min-h-[44px] px-1 rounded-md font-medium cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Cookies
            </button>
            <button
              type="button"
              onClick={() => navigate('/refund-policy')}
              className="hover:text-foreground transition-colors min-h-[44px] px-1 rounded-md font-medium cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Refund Policy
            </button>
            <button
              type="button"
              onClick={() => navigate('/account-deletion')}
              className="hover:text-foreground transition-colors min-h-[44px] px-1 rounded-md font-medium cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Account Deletion
            </button>
            <span className="hidden sm:inline text-border" aria-hidden="true">|</span>
            <span className="text-muted-foreground whitespace-nowrap">© 2026 Kinetic</span>
          </div>
        </div>
      </footer>
      </div>
    </div>
  );
}

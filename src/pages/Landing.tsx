import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion, AnimatePresence, useScroll, useTransform } from 'framer-motion';
import {
  Target,
  ArrowRight,
  Activity,
  Check,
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
  MysteriousClipReveal,
  AtmosphericLift,
  TelemetryStaggerContainer,
  TelemetryStaggerItem,
} from '@/components/motion';
import { WOODSMOKE, hexToRgba } from '@/tokens/colors';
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

    // 5 Full-viewport harmonic trajectory waves derived from Woodsmoke palette stops
    const waveLines = isDark
      ? [
          { amp: 36, freq: 0.0011, speed: 0.65, color: hexToRgba(WOODSMOKE['50'], 0.44), yOffset: height * 0.18, lineWidth: 2.2 },
          { amp: 48, freq: 0.0009, speed: 0.50, color: hexToRgba(WOODSMOKE['50'], 0.50), yOffset: height * 0.36, lineWidth: 2.6 },
          { amp: 32, freq: 0.0013, speed: 0.75, color: hexToRgba(WOODSMOKE['200'], 0.36), yOffset: height * 0.54, lineWidth: 2.0 },
          { amp: 42, freq: 0.0010, speed: 0.45, color: hexToRgba(WOODSMOKE['300'], 0.32), yOffset: height * 0.72, lineWidth: 2.0 },
          { amp: 50, freq: 0.0007, speed: 0.35, color: hexToRgba(WOODSMOKE['400'], 0.24), yOffset: height * 0.88, lineWidth: 1.8 },
        ]
      : [
          { amp: 36, freq: 0.0011, speed: 0.65, color: hexToRgba(WOODSMOKE['900'], 0.36), yOffset: height * 0.18, lineWidth: 2.2 },
          { amp: 48, freq: 0.0009, speed: 0.50, color: hexToRgba(WOODSMOKE['900'], 0.42), yOffset: height * 0.36, lineWidth: 2.6 },
          { amp: 32, freq: 0.0013, speed: 0.75, color: hexToRgba(WOODSMOKE['800'], 0.30), yOffset: height * 0.54, lineWidth: 2.0 },
          { amp: 42, freq: 0.0010, speed: 0.45, color: hexToRgba(WOODSMOKE['700'], 0.26), yOffset: height * 0.72, lineWidth: 2.0 },
          { amp: 50, freq: 0.0007, speed: 0.35, color: hexToRgba(WOODSMOKE['600'], 0.20), yOffset: height * 0.88, lineWidth: 1.8 },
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
          ctx.strokeStyle = isDark ? hexToRgba(WOODSMOKE['50'], 0.28) : hexToRgba(WOODSMOKE['900'], 0.22);
          ctx.lineWidth = p.radius * 0.9;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(p.x, y, p.radius * 2.8, 0, Math.PI * 2);
        ctx.fillStyle = isDark ? hexToRgba(WOODSMOKE['50'], 0.18) : hexToRgba(WOODSMOKE['900'], 0.14);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(p.x, y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = isDark ? hexToRgba(WOODSMOKE['50'], 0.95) : hexToRgba(WOODSMOKE['900'], 0.85);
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
        "relative isolate flex items-center h-8 sm:h-9 w-[76px] sm:w-[82px] p-1 rounded-full cursor-pointer select-none whitespace-nowrap transition-[border-color,background-color,transform] duration-200",
        "border border-border dark:border-foreground/15",
        "bg-muted/95 dark:bg-card/95",
        "shadow-card",
        "hover:border-foreground/40 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        isDark ? "justify-end" : "justify-start"
      )}
    >
      {/* Background mechanical track indicators */}
      <div className="absolute inset-0 flex items-center justify-between px-2.5 pointer-events-none select-none">
        <span
          className={cn(
            "text-[9px] font-mono font-bold tracking-widest transition-opacity duration-200",
            isDark ? "opacity-100 text-muted-foreground" : "opacity-0"
          )}
        >
          LUNAR
        </span>
        <span
          className={cn(
            "text-[9px] font-mono font-bold tracking-widest transition-opacity duration-200 ml-auto",
            !isDark ? "opacity-100 text-muted-foreground" : "opacity-0"
          )}
        >
          SOLAR
        </span>
      </div>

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

// -- THE THREE PILLARS --
const principles = [
  {
    step: '01',
    eyebrow: 'DAILY CLARITY',
    title: 'One Focus Each Day',
    what: 'Choose the single highest-impact task before opening anything else.',
    why: 'Completing one decisive task beats checking off twenty trivial errands.',
    rule: 'Strict 1 Focus Cap',
    icon: Target,
  },
  {
    step: '02',
    eyebrow: 'HABIT STABILITY',
    title: 'Two Supporting Routines',
    what: 'Pair your focus with lightweight daily routines that hold steady on busy days.',
    why: 'Small repeatable habits maintain rhythm without requiring heavy willpower.',
    rule: '2 Routine Anchor',
    icon: Layers,
  },
  {
    step: '03',
    eyebrow: 'RESILIENT PROGRESS',
    title: 'The ±10% Trajectory Buffer',
    what: 'A built-in safety margin calibrated across your 90-day goal timeline.',
    why: 'Cumulative pace absorbs occasional off-days instead of resetting your work to zero.',
    rule: '±10% Safety Buffer',
    icon: Compass,
  },
];

// -- 4-STAGE TRAJECTORY ENGINE CONSOLE (INTERACTIVE & LIVING CADENCE) --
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
      title: 'Choose Direction',
      tag: 'DAY 01 // HORIZON',
      desc: 'Define the single meaningful objective you want to achieve over the next 90 days. We compute your nominal baseline trajectory.',
      metric: '1.00x Baseline Velocity',
      badge: 'Target Locked',
      icon: Target,
    },
    {
      num: '02',
      title: "Lock Today's Focus",
      tag: 'DAILY THRUST (+35%)',
      desc: 'Each morning, select the one decisive needle-mover. Completing it generates +35% thrust, lifting your forward vector above baseline.',
      metric: '+35% Daily Thrust Added',
      badge: 'Needle-Mover Active',
      icon: Zap,
    },
    {
      num: '03',
      title: 'Anchor 2 Routines',
      tag: 'CADENCE STABILIZERS',
      desc: 'Lock in two lightweight companion routines that stabilize your daily cadence. Together, they compound into peak 1.25x velocity.',
      metric: '1.25x Peak Velocity (+16d Margin)',
      badge: 'Dual Cadence Anchored',
      icon: Layers,
    },
    {
      num: '04',
      title: 'Trajectory Absorbs the Shock',
      tag: '±10% BUFFER CONE',
      desc: "When life interrupts, you don't lose 60 days. The ±10% mathematical buffer absorbs the deviation. Streaks reset; your trajectory continues.",
      metric: '1.08x Resilient Velocity (Protected)',
      badge: 'Shock Absorbed',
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
    <section ref={sectionRef} id="system-in-practice" className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-12 sm:py-20 md:py-24">
      {/* Section Header with Clip Reveal & Atmospheric Lift */}
      <div className="text-left max-w-2xl mb-10 sm:mb-14">
        <AtmosphericLift yOffset={14}>
          <p className="text-xs font-mono font-semibold text-muted-foreground tracking-widest uppercase mb-2">
            How It Works
          </p>
        </AtmosphericLift>

        <MysteriousClipReveal direction="horizontal" duration={0.8} showLaserGlint={true}>
          <h2 className="font-display font-bold text-2xl sm:text-4xl text-foreground tracking-tight text-left">
            How The System Works In Practice
          </h2>
        </MysteriousClipReveal>

        <AtmosphericLift yOffset={14} delay={0.15}>
          <p className="text-[13px] sm:text-sm text-muted-foreground mt-2 leading-relaxed text-left">
            See how one daily focus and a ±10% buffer handle real life across 90 days.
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
                    STAGE {steps[activeStep].num} // {steps[activeStep].tag}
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
                      <line x1="30" y1="120" x2="370" y2="45" stroke="currentColor" strokeWidth="2.5" strokeDasharray="6 6" strokeOpacity="0.4" vectorEffect="non-scaling-stroke" />
                      <circle cx="30" cy="120" r="5" fill="currentColor" />
                      <circle cx="370" cy="45" r="5" fill="currentColor" fillOpacity="0.5" />
                      <text x="40" y="125" fill="currentColor" fontSize="10" fontFamily="monospace">DAY 01 (ORIGIN)</text>
                      <text x="270" y="38" fill="currentColor" fontSize="10" fontFamily="monospace">DAY 90 HORIZON</text>
                    </g>
                  )}

                  {/* Step 1: Focus Injection (+35% Thrust) */}
                  {activeStep === 1 && (
                    <g className="transition-opacity duration-300">
                      <path d="M 30,120 Q 180,95 240,65" fill="none" stroke="currentColor" strokeWidth="3.5" vectorEffect="non-scaling-stroke" />
                      <circle cx="240" cy="65" r="6" fill="currentColor" />
                      <line x1="240" y1="65" x2="370" y2="35" stroke="currentColor" strokeWidth="2" strokeDasharray="4 4" strokeOpacity="0.5" vectorEffect="non-scaling-stroke" />
                      <text x="170" y="55" fill="currentColor" fontSize="11" fontWeight="bold" fontFamily="monospace">+35% THRUST INJECTED</text>
                    </g>
                  )}

                  {/* Step 2: 2 Routines Anchored (Compounding Ascent) */}
                  {activeStep === 2 && (
                    <g className="transition-opacity duration-300">
                      <path d="M 30,120 C 130,110 200,60 370,22" fill="none" stroke="currentColor" strokeWidth="3.5" vectorEffect="non-scaling-stroke" />
                      <circle cx="370" cy="22" r="6" fill="currentColor" />
                      <text x="220" y="20" fill="currentColor" fontSize="11" fontWeight="bold" fontFamily="monospace">1.25x PEAK VELOCITY</text>
                    </g>
                  )}

                  {/* Step 3: Buffer Absorbs The Shock */}
                  {activeStep === 3 && (
                    <g className="transition-opacity duration-300">
                      {/* Buffer Cone Polygon */}
                      <path d="M 180,68 C 240,60 320,30 380,24 L 380,54 C 320,50 240,78 180,82 Z" fill="url(#pinBufferGrad)" />
                      <path d="M 180,68 C 240,60 320,30 380,24" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" strokeOpacity="0.4" vectorEffect="non-scaling-stroke" />
                      <path d="M 180,82 C 240,78 320,50 380,54" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" strokeOpacity="0.4" vectorEffect="non-scaling-stroke" />

                      {/* Trajectory with temporary dip cushioned inside buffer */}
                      <path d="M 30,120 C 120,110 180,72 230,76 C 280,80 320,40 375,34" fill="none" stroke="currentColor" strokeWidth="3.5" vectorEffect="non-scaling-stroke" />

                      {/* Shock absorption marker */}
                      <circle cx="230" cy="76" r="4.5" fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                      <text x="200" y="98" fill="currentColor" fontSize="10" fontFamily="monospace">DIP ABSORBED</text>
                      <text x="240" y="30" fill="currentColor" fontSize="10" fontWeight="bold" fontFamily="monospace">90D TARGET PRESERVED</text>
                    </g>
                  )}
                </svg>

                {/* Bottom Console Telemetry Readout */}
                <div className="flex items-center justify-between pt-2 border-t border-border/60 text-[12px] font-mono tabular-nums">
                  <span className="text-muted-foreground">VELOCITY ENGINE:</span>
                  <span className="text-foreground font-bold">{steps[activeStep].metric}</span>
                </div>
              </div>

              {/* Subtext description below graphic */}
              <div className="mt-3 p-3 rounded-[12px] bg-muted/40 border border-foreground/10 flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
                <span className="text-muted-foreground truncate">
                  {activeStep === 3
                    ? 'Streak Apps: Reset to 0 | Kinetic: Trajectory Absorbs Drift ✓'
                    : 'Deterministic Trajectory • 1 Primary Focus + 2 Routines'}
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
                    className="absolute bottom-0 inset-x-0 h-0.5 bg-foreground origin-left transition-transform duration-150"
                    style={{ transform: `scaleX(${Math.max(0, Math.min(1, stepProgress / 100))})` }}
                  />
                )}

                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={cn(
                        "size-6 sm:size-7 rounded-md flex items-center justify-center text-xs font-mono font-bold tabular-nums transition-colors",
                        isActive ? "bg-foreground text-background" : "bg-muted text-muted-foreground"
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

export default function Landing() {
  const navigate = useNavigate();
  const { resolvedMode } = useThemeContext();
  const isDark = resolvedMode === 'dark';
  const shouldReduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();

  // Task Completion State for Live Trajectory Engine
  const [focusDone, setFocusDone] = useState<boolean>(true);
  const [routine1Done, setRoutine1Done] = useState<boolean>(true);
  const [routine2Done, setRoutine2Done] = useState<boolean>(false);
  const [hoveredStep, setHoveredStep] = useState<number | null>(null);

  // Target element refs for precision human mouse simulation
  const consoleRef = useRef<HTMLDivElement | null>(null);
  const focusBoxRef = useRef<HTMLDivElement | null>(null);
  const routine1BoxRef = useRef<HTMLDivElement | null>(null);
  const routine2BoxRef = useRef<HTMLDivElement | null>(null);
  const graphNodeRef = useRef<HTMLDivElement | null>(null);
  const todayCircleRef = useRef<SVGCircleElement | null>(null);
  const velocityBadgeRef = useRef<HTMLDivElement | null>(null);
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

  // Dynamic velocity index based on task thrust
  const todayScore = (focusDone ? 35 : 0) + (routine1Done ? 10 : 0) + (routine2Done ? 10 : 0) + 45;
  const velocityNum = parseFloat((todayScore / 80).toFixed(2));
  const velocity = velocityNum.toFixed(2);
  const isAhead = velocityNum >= 1.05;
  const isInBuffer = velocityNum >= 0.90 && velocityNum < 1.05;
  const daysMargin = focusDone
    ? routine1Done && routine2Done
      ? 16
      : routine1Done || routine2Done
      ? 11
      : 6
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
  const projectedEndY = focusDone
    ? routine1Done && routine2Done
      ? 39.5
      : routine1Done || routine2Done
      ? 46.5
      : 53
    : routine1Done || routine2Done
    ? 66
    : 74;

  const ctrl1X = fixedTodayX + 55;
  const ctrl1Y = fixedTodayY - (fixedTodayY - projectedEndY) * 0.42;
  const ctrl2X = endX - 55;
  const ctrl2Y = projectedEndY + 5.5;
  const projectedPath = `M ${fixedTodayX},${fixedTodayY} C ${ctrl1X},${ctrl1Y} ${ctrl2X},${ctrl2Y} ${endX},${projectedEndY}`;

  // -- SNEAK PEEK AUTO-PLAYING SIMULATED MOUSE ENGINE --
  useEffect(() => {
    if (!isPlayingWalkthrough || !isConsoleVisible) return;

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

        setFocusDone(false);
        setRoutine1Done(false);
        setRoutine2Done(false);
        setIsClicking(false);
        setActivePressedTarget(null);
        setCursorLabel('1 Focus / Day');

        const initTarget = getTargetPos(focusBoxRef.current, { x: 300, y: 180 });
        setSimCursorPos({ x: initTarget.x - 40, y: Math.max(30, initTarget.y - 70) });

        await wait(1000);
        if (cancelled) return;
        const focusPos = getTargetPos(focusBoxRef.current, { x: 300, y: 180 });
        setSimCursorPos(focusPos);

        await wait(600);
        if (cancelled) return;

        setIsClicking(true);
        setActivePressedTarget('focus');
        setCursorLabel('+35% Thrust');
        setFocusDone(true);
        await wait(320);
        if (cancelled) return;

        setIsClicking(false);
        setActivePressedTarget(null);

        await wait(1100);
        if (cancelled) return;

        setCursorLabel('Routine 01 (Reading)');
        const r1Pos = getTargetPos(routine1BoxRef.current, { x: 300, y: 240 });
        setSimCursorPos(r1Pos);
        await wait(750);
        if (cancelled) return;

        await wait(300);
        if (cancelled) return;
        setIsClicking(true);
        setActivePressedTarget('routine1');
        setCursorLabel('+10% Cadence');
        setRoutine1Done(true);
        await wait(320);
        if (cancelled) return;

        setIsClicking(false);
        setActivePressedTarget(null);
        await wait(700);
        if (cancelled) return;

        setCursorLabel('Today Milestone (Fixed)');
        const todayPos = getTargetPos(todayCircleRef.current, { x: 180, y: 130 });
        setSimCursorPos(todayPos);
        await wait(1200);
        if (cancelled) return;

        setCursorLabel('±10% Safety Buffer');
        setSimCursorPos({ x: todayPos.x + 45, y: todayPos.y - 12 });
        await wait(1400);
        if (cancelled) return;

        setCursorLabel('Routine 02 (Review)');
        const r2Pos = getTargetPos(routine2BoxRef.current, { x: 300, y: 300 });
        setSimCursorPos(r2Pos);
        await wait(850);
        if (cancelled) return;

        await wait(300);
        if (cancelled) return;
        setIsClicking(true);
        setActivePressedTarget('routine2');
        setCursorLabel('Peak Velocity (1.25x)');
        setRoutine2Done(true);
        await wait(320);
        if (cancelled) return;

        setIsClicking(false);
        setActivePressedTarget(null);
        await wait(800);
        if (cancelled) return;

        const badgePos = getTargetPos(velocityBadgeRef.current, { x: 420, y: 55 });
        setSimCursorPos(badgePos);
        await wait(1500);
        if (cancelled) return;

        setCursorLabel('Reset Loop');
        const resetPos = getTargetPos(resetBtnRef.current, { x: 420, y: 170 });
        setSimCursorPos(resetPos);
        await wait(800);
        if (cancelled) return;

        setIsClicking(true);
        setActivePressedTarget('reset');
        setFocusDone(false);
        setRoutine1Done(false);
        setRoutine2Done(false);
        await wait(320);
        if (cancelled) return;

        setIsClicking(false);
        setActivePressedTarget(null);
        await wait(800);
        if (cancelled) return;
      }
    };

    runScript();

    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
      if (tickerId) clearInterval(tickerId);
    };
  }, [isPlayingWalkthrough, isConsoleVisible]);

  return (
    <div className="min-h-screen bg-background relative overflow-x-clip text-foreground selection:bg-foreground/20 selection:text-foreground">
      {/* Scroll Scrub Progress Bar */}
      <motion.div
        style={{ scaleX: scrollYProgress, transformOrigin: '0%' }}
        className="fixed top-0 inset-x-0 h-[2.5px] bg-foreground z-[70] pointer-events-none opacity-90 shadow-[0_0_10px_hsl(var(--foreground)/0.35)]"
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
              <div className="p-1 rounded-xl bg-card/90 border border-foreground/15 dark:border-foreground/10 shadow-xs shrink-0 backdrop-blur-md">
                <SystemLogo size={22} className="sm:hidden" />
                <SystemLogo size={26} className="hidden sm:block" />
              </div>
              <div className="min-w-0 flex items-center gap-2">
                <span className="font-display font-extrabold text-xs sm:text-sm tracking-tight text-foreground uppercase truncate">
                  Kinetic
                </span>
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[9px] font-mono font-medium tracking-wider bg-muted/80 text-muted-foreground border border-border/80">
                  <span className="size-1.5 rounded-full bg-foreground" />
                  LOCAL ENCLAVE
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

      {/* -- HERO SECTION: HUMAN OUTCOME FIRST, THEN SYSTEM MECHANISM -- */}
      <section className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 md:px-8 pt-24 sm:pt-32 pb-8 sm:pb-16 text-center isolate">
        {/* Main Headline: Outcome-First with Monochromatic Gradient & Mysterious Clip Reveal */}
        <MysteriousClipReveal direction="horizontal" duration={0.9} delay={0.08} showLaserGlint={true} className="max-w-4xl mx-auto mb-3 sm:mb-5 px-2">
          <h1 className="font-display font-bold text-3xl sm:text-5xl md:text-6xl lg:text-7xl tracking-tight leading-[1.12]">
            <span className="bg-gradient-to-b from-foreground/90 via-foreground/85 to-foreground bg-clip-text text-transparent block sm:inline">
              You don't need to be perfect
            </span>{' '}
            <span className="bg-gradient-to-b from-foreground via-foreground/95 to-foreground/80 bg-clip-text text-transparent font-bold block sm:inline">
              to keep improving.
            </span>
          </h1>
        </MysteriousClipReveal>

        {/* Concise Subline */}
        <AtmosphericLift yOffset={20} duration={0.7} delay={0.2} className="max-w-xl mx-auto mb-6 sm:mb-8 px-2">
          <p className="text-sm sm:text-lg font-medium text-muted-foreground leading-relaxed text-center">
            One daily focus with a ±10% safety buffer so an off-day never resets your progress.
          </p>
        </AtmosphericLift>

        {/* Single Primary CTA */}
        <AtmosphericLift yOffset={18} duration={0.65} delay={0.3} className="flex flex-col items-center justify-center mb-8 sm:mb-12 px-3 max-w-md sm:max-w-none mx-auto">
          <Magnetic strength={0.25}>
            <Button
              variant="default"
              data-cuelume-press="press"
              data-cuelume-release="release"
              data-cuelume-hover="tick"
              onClick={() => navigate('/onboarding')}
              className="w-full sm:w-auto min-h-[44px] h-11 sm:h-12 px-7 sm:px-9 font-display text-xs sm:text-sm font-semibold bg-foreground text-background hover:bg-foreground/90 shadow-elevated active:scale-[0.96] rounded-[12px] group transition-transform whitespace-nowrap"
            >
              <span>Start My 90-Day Trajectory</span>
              <ArrowRight className="size-4 ml-2 transition-transform duration-200 group-hover:translate-x-1.5" />
            </Button>
          </Magnetic>
        </AtmosphericLift>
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
                    LIVE TRAJECTORY
                  </span>
                </div>

                {/* Mode Badge */}
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-background/80 border border-border/80 text-[12px] text-muted-foreground backdrop-blur-sm shadow-xs whitespace-nowrap">
                    <span className={`size-1.5 rounded-full ${isPlayingWalkthrough ? 'bg-foreground' : 'bg-muted-foreground'}`} />
                    <span>{isPlayingWalkthrough ? 'Guided Tour' : 'Interactive'}</span>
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
                  {isPlayingWalkthrough && (() => {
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

                {/* Status Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 sm:pb-5 border-b border-foreground/10">
                  <div className="flex items-center gap-3">
                    <div className="size-9 sm:size-10 rounded-xl bg-muted/80 border border-foreground/10 flex items-center justify-center text-foreground shrink-0 backdrop-blur-md">
                      <Activity className="size-4 sm:size-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display font-bold text-xs sm:text-sm text-foreground uppercase tracking-tight">
                          Live Trajectory Projection
                        </span>
                      </div>
                      <p className="hidden sm:block text-xs text-muted-foreground font-mono mt-0.5">
                        Toggle tasks below to watch your projected pace update
                      </p>
                    </div>
                  </div>

                  {/* Velocity Readout */}
                  <div
                    ref={velocityBadgeRef}
                    className="flex items-center gap-3 bg-muted/40 border border-foreground/10 rounded-[12px] px-3 sm:px-3.5 py-1.5 backdrop-blur-md"
                  >
                    <div className="text-right">
                      <div className="text-[12px] text-muted-foreground font-mono uppercase tracking-wider">
                        Velocity Index
                      </div>
                      <div className="font-mono font-bold text-xs sm:text-base text-foreground flex items-center justify-end gap-1.5 tabular-nums">
                        <span>{velocity}x</span>
                        <span className="text-[12px] px-2 py-0.5 rounded bg-foreground text-background font-bold whitespace-nowrap">
                          {isAhead ? 'AHEAD' : isInBuffer ? 'IN BUFFER' : 'ABSORBING DRIFT'}
                        </span>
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
                          <span className="size-2 rounded-full bg-foreground" />
                          Fixed History → Projected Trajectory
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="size-2 rounded-sm bg-muted-foreground/30 border border-border" />
                          Stationary ±10% Buffer
                        </span>
                        <span className="text-foreground font-semibold">D1 → D90</span>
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
                          <text x={endX - 4} y={targetHorizonY - 6} textAnchor="end" fill="currentColor" opacity="0.6" fontSize="9" fontFamily="monospace">
                            TARGET HORIZON (1.0x)
                          </text>

                          {/* Vertical Indicator: FIXED TODAY Milestone */}
                          <line x1={fixedTodayX} y1={24} x2={fixedTodayX} y2={186} stroke="currentColor" strokeOpacity="0.18" strokeDasharray="2 2" />
                          <text x={fixedTodayX} y={198} textAnchor="middle" fill="currentColor" fontSize="9" fontFamily="monospace" fontWeight="bold">
                            TODAY
                          </text>

                          {/* Milestone Labels */}
                          <text x={startX} y={198} textAnchor="start" fill="currentColor" opacity="0.4" fontSize="8" fontFamily="monospace">
                            D1
                          </text>
                          <text x={125} y={198} textAnchor="middle" fill="currentColor" opacity="0.4" fontSize="8" fontFamily="monospace">
                            D24
                          </text>
                          <text x={345} y={198} textAnchor="middle" fill="currentColor" opacity="0.4" fontSize="8" fontFamily="monospace">
                            D68
                          </text>
                          <text x={endX} y={198} textAnchor="end" fill="currentColor" opacity="0.8" fontSize="8" fontFamily="monospace">
                            D90 GOAL
                          </text>

                          {/* 1. FIXED ±10% Buffer Cone */}
                          <path d={bufferPolygon} fill="url(#monochromeBufferGrad)" />
                          <path d={bufferUpperPath} fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" strokeOpacity={isDark ? 0.45 : 0.35} />
                          <path d={bufferLowerPath} fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" strokeOpacity={isDark ? 0.45 : 0.35} />

                          {/* 2. FIXED Past Historical Line (D1 -> Today) */}
                          <path
                            d={historicalPath}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeOpacity="0.65"
                            strokeLinecap="round"
                          />

                          {/* Past History Nodes (Fixed) */}
                          <circle cx={startX} cy={startY} r="3" fill="currentColor" opacity="0.6" />
                          <circle cx={90} cy={160} r="2.5" fill="currentColor" opacity="0.6" />
                          <circle cx={150} cy={142} r="2.5" fill="currentColor" opacity="0.7" />

                          {/* 3. ONLY THE CURVED LINE AFTER TODAY MOVES DYNAMICALLY */}
                          <motion.path
                            d={projectedPath}
                            initial={{ d: projectedPath }}
                            animate={{ d: projectedPath }}
                            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            filter="url(#monochromeGlow)"
                          />

                          {/* TODAY Anchor Node (Fixed) */}
                          <circle
                            ref={todayCircleRef}
                            cx={fixedTodayX}
                            cy={fixedTodayY}
                            r="5.5"
                            fill="currentColor"
                          />
                          <circle
                            cx={fixedTodayX}
                            cy={fixedTodayY}
                            r="9"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.2"
                            strokeOpacity="0.4"
                            vectorEffect="non-scaling-stroke"
                          />

                          {/* Dynamic Forward Projected Goal Node at Day 90 */}
                          <motion.circle
                            cx={endX}
                            cy={projectedEndY}
                            initial={{ cy: projectedEndY }}
                            animate={{ cy: projectedEndY }}
                            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                            r="5.5"
                            fill="currentColor"
                          />
                        </svg>

                        {/* Embedded Telemetry Status Badge */}
                        <div className="absolute right-2 top-2 px-2.5 py-1 rounded-md bg-card/90 border border-foreground/10 text-[12px] font-mono text-foreground backdrop-blur-md shadow-card tabular-nums">
                          {isAhead ? `+${daysMargin}d Ahead • Accelerating` : isInBuffer ? 'Inside ±10% Buffer' : 'Buffer Absorbing Drift'}
                        </div>
                      </div>
                    </div>

                    {/* Telemetry Strip Under Graph */}
                    <div className="grid grid-cols-3 gap-3 p-2.5 sm:p-3 rounded-[12px] border border-foreground/10 bg-background/60 dark:bg-card/30 backdrop-blur-md text-center tabular-nums">
                      <div>
                        <span className="text-[12px] font-mono text-muted-foreground uppercase">
                          <span className="hidden sm:inline">Trajectory </span>Horizon
                        </span>
                        <p className="font-mono font-bold text-xs sm:text-sm mt-0.5 text-foreground">
                          {isAhead ? `+${daysMargin}d Margin` : isInBuffer ? 'Protected' : '-4d Off-Pace'}
                        </p>
                      </div>
                      <div className="px-1">
                        <span className="text-[12px] font-mono text-muted-foreground uppercase">
                          <span className="hidden sm:inline">Buffer </span>Tolerance
                        </span>
                        <p className="font-mono font-bold text-xs sm:text-sm text-foreground mt-0.5">
                          ±10% Cone
                        </p>
                      </div>
                      <div>
                        <span className="text-[12px] font-mono text-muted-foreground uppercase">
                          <span className="hidden sm:inline">Daily </span>Tasks
                        </span>
                        <p className="font-mono font-bold text-xs sm:text-sm text-foreground mt-0.5">
                          {completedCount}/3 Done
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Right: Tactile Daily Anchor Console */}
                  <div className="lg:col-span-5 flex flex-col justify-center space-y-3">
                    <div className="p-3.5 sm:p-4 rounded-[20px] border border-foreground/10 bg-card/80 backdrop-blur-xl shadow-card kinetic-specular-box">
                      <div className="flex items-center justify-between pb-2.5 sm:pb-3 border-b border-border/50">
                        <div className="flex items-center gap-2">
                          <Target className="size-4 text-foreground" />
                          <span className="font-display font-semibold text-xs text-foreground tracking-wide uppercase">
                            DAILY ANCHOR (1 FOCUS + 2 ROUTINES)
                          </span>
                        </div>
                        <button
                          ref={resetBtnRef}
                          type="button"
                          data-cuelume-press="toggle"
                          data-cuelume-hover="tick"
                          onClick={() => {
                            handleUserActivity();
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
                                    ? 'bg-foreground border-foreground text-background'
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
                                    +35% THRUST
                                  </span>
                                </div>
                                <p
                                  className={`text-[13px] sm:text-sm font-medium mt-1 leading-snug transition-colors ${
                                    focusDone ? 'line-through text-muted-foreground' : 'text-foreground font-semibold'
                                  }`}
                                >
                                  Finalize core mathematical buffer specification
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
                                    ? 'border-foreground bg-foreground text-background'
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
                                Morning Deep Reading (45m)
                              </span>
                            </div>
                            <span className="text-[12px] font-mono text-muted-foreground shrink-0 ml-2 whitespace-nowrap tabular-nums">
                              +10% CADENCE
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
                                    ? 'border-foreground bg-foreground text-background'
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
                                Evening Trajectory Review
                              </span>
                            </div>
                            <span className="text-[12px] font-mono text-muted-foreground shrink-0 ml-2 whitespace-nowrap tabular-nums">
                              +10% HABIT SEAL
                            </span>
                          </div>
                        </TelemetryStaggerItem>
                      </TelemetryStaggerContainer>

                      {/* Execution Bar */}
                      <div className="mt-3 pt-2.5 sm:pt-3 border-t border-border/40">
                        <div className="flex justify-between text-[12px] font-mono mb-1.5 tabular-nums">
                          <span className="text-muted-foreground">Cadence Progress</span>
                          <span className="font-bold text-foreground">
                            {completedCount === 3
                              ? '100% (Peak Velocity)'
                              : completedCount === 2
                              ? '66% (Accelerating)'
                              : completedCount === 1
                              ? '33% (On Track)'
                              : '0% (Buffer Absorbing)'}
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full w-full origin-left bg-foreground transition-transform duration-300 rounded-full"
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
                    <span className={`absolute inline-flex h-full w-full rounded-full ${isPlayingWalkthrough ? 'animate-kinetic-beacon bg-foreground' : 'bg-muted-foreground opacity-50'}`} />
                    <span className={`relative inline-flex size-2 rounded-full ${isPlayingWalkthrough ? 'bg-foreground' : 'bg-muted-foreground'}`} />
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
                    {isPlayingWalkthrough ? 'Tap any card to interact' : 'Resumes automatically in 4s'}
                  </span>
                  <span className="text-[12px] font-mono text-muted-foreground sm:hidden">
                    {isPlayingWalkthrough ? 'Tap to test' : 'Auto-resumes'}
                  </span>
                </div>
              </div>
            </div>
          </MysteriousClipReveal>
        </div>
      </section>

      {/* -- SECTION: THIS IS FOR YOU IF... -- */}
      <section className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 md:px-8 py-12 sm:py-16">
        <div className="text-left max-w-2xl mb-8 sm:mb-12">
          <AtmosphericLift yOffset={14}>
            <p className="text-xs font-mono font-semibold text-muted-foreground tracking-widest uppercase mb-2">
              WHO THIS IS FOR
            </p>
          </AtmosphericLift>

          <MysteriousClipReveal direction="horizontal" duration={0.8} showLaserGlint={true}>
            <h2 className="font-display font-bold text-2xl sm:text-4xl text-foreground tracking-tight text-left">
              Built for people who are tired of starting over
            </h2>
          </MysteriousClipReveal>
        </div>

        <TelemetryStaggerContainer staggerDelay={0.08} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
          <TelemetryStaggerItem>
            <div className="p-4 sm:p-5 rounded-[20px] border border-foreground/15 dark:border-foreground/10 bg-card/60 backdrop-blur-xl shadow-card kinetic-specular-box flex items-start gap-3 h-full">
              <div className="size-8 rounded-xl bg-muted/80 border border-border/80 flex items-center justify-center shrink-0 mt-0.5 text-foreground">
                <RotateCcw className="size-4" />
              </div>
              <div>
                <h3 className="font-display font-semibold text-sm sm:text-base text-foreground">
                  One busy week shouldn't reset your count
                </h3>
                <p className="text-[13px] text-muted-foreground mt-1 leading-relaxed">
                  You build momentum, miss one day when life interrupts, and watch a zero wipe out weeks of real effort.
                </p>
              </div>
            </div>
          </TelemetryStaggerItem>

          <TelemetryStaggerItem>
            <div className="p-4 sm:p-5 rounded-[20px] border border-foreground/15 dark:border-foreground/10 bg-card/60 backdrop-blur-xl shadow-card kinetic-specular-box flex items-start gap-3 h-full">
              <div className="size-8 rounded-xl bg-muted/80 border border-border/80 flex items-center justify-center shrink-0 mt-0.5 text-foreground">
                <Layers className="size-4" />
              </div>
              <div>
                <h3 className="font-display font-semibold text-sm sm:text-base text-foreground">
                  Your to-do list became a backlog of guilt
                </h3>
                <p className="text-[13px] text-muted-foreground mt-1 leading-relaxed">
                  Carrying overdue tasks forward every night leaves you managing lists instead of doing the work.
                </p>
              </div>
            </div>
          </TelemetryStaggerItem>

          <TelemetryStaggerItem>
            <div className="p-4 sm:p-5 rounded-[20px] border border-foreground/15 dark:border-foreground/10 bg-card/60 backdrop-blur-xl shadow-card kinetic-specular-box flex items-start gap-3 h-full">
              <div className="size-8 rounded-xl bg-muted/80 border border-border/80 flex items-center justify-center shrink-0 mt-0.5 text-foreground">
                <TrendingUp className="size-4" />
              </div>
              <div>
                <h3 className="font-display font-semibold text-sm sm:text-base text-foreground">
                  Calm progress without game mechanics
                </h3>
                <p className="text-[13px] text-muted-foreground mt-1 leading-relaxed">
                  No streak flames, badges, or points—just clear proof that your goal timeline stays on pace.
                </p>
              </div>
            </div>
          </TelemetryStaggerItem>

          <TelemetryStaggerItem>
            <div className="p-4 sm:p-5 rounded-[20px] border border-foreground/15 dark:border-foreground/10 bg-card/60 backdrop-blur-xl shadow-card kinetic-specular-box flex items-start gap-3 h-full">
              <div className="size-8 rounded-xl bg-muted/80 border border-border/80 flex items-center justify-center shrink-0 mt-0.5 text-foreground">
                <ShieldCheck className="size-4" />
              </div>
              <div>
                <h3 className="font-display font-semibold text-sm sm:text-base text-foreground">
                  Check in and get back to your day
                </h3>
                <p className="text-[13px] text-muted-foreground mt-1 leading-relaxed">
                  One primary focus, up to five routines, and a quick daily log instead of endless screen time.
                </p>
              </div>
            </div>
          </TelemetryStaggerItem>
        </TelemetryStaggerContainer>
      </section>

      {/* -- SECTION: VISUAL CORE CONCEPT (FRAGILE STREAK VS. PROTECTED TRAJECTORY) -- */}
      <section className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 md:px-8 py-10 sm:py-16">
        <div className="text-left max-w-2xl mb-8 sm:mb-12">
          <AtmosphericLift yOffset={14}>
            <p className="text-xs font-mono font-semibold text-muted-foreground tracking-widest uppercase mb-2">
              THE DIFFERENCE
            </p>
          </AtmosphericLift>

          <MysteriousClipReveal direction="horizontal" duration={0.8} showLaserGlint={true}>
            <h2 className="font-display font-bold text-2xl sm:text-4xl text-foreground tracking-tight text-left">
              Rigid chains vs. a buffered timeline.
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
                    TRADITIONAL HABIT APPS
                  </span>
                  <span className="text-xs font-mono text-muted-foreground font-semibold">
                    Binary Streak
                  </span>
                </div>
                <h3 className="font-display font-bold text-lg text-foreground mb-3">
                  One Miss = Complete Reset
                </h3>

                {/* Visual Timeline Diagram */}
                <div className="p-3 rounded-[12px] bg-background/80 border border-border/60 font-mono text-[12px] mb-4 space-y-2 tabular-nums">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span className="flex items-center gap-1"><CheckCircle2 className="size-3 text-foreground" /> D1</span>
                    <span>→</span>
                    <span className="flex items-center gap-1"><CheckCircle2 className="size-3 text-foreground" /> D2</span>
                    <span>→</span>
                    <span className="flex items-center gap-1"><CheckCircle2 className="size-3 text-foreground" /> D3</span>
                    <span>→</span>
                    <span className="flex items-center gap-1 text-foreground font-bold underline"><XCircle className="size-3 text-foreground" /> MISS</span>
                    <span>→</span>
                    <span className="text-foreground font-bold">RESET (0)</span>
                  </div>
                </div>
              </div>

              <p className="text-[13px] text-muted-foreground leading-relaxed mt-2">
                An unavoidable disruption resets your counter to zero, throwing away weeks of prior consistency.
              </p>
            </div>
          </TelemetryStaggerItem>

          {/* Protected Trajectory Card (Kinetic) */}
          <TelemetryStaggerItem>
            <div className="rounded-[20px] border border-foreground/20 dark:border-foreground/15 bg-card/85 dark:bg-card/60 p-5 sm:p-6 backdrop-blur-xl shadow-elevated kinetic-specular-box relative h-full flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-[12px] font-mono px-2 py-0.5 rounded bg-foreground text-background font-bold">
                    KINETIC
                  </span>
                  <span className="text-xs font-mono text-foreground font-semibold tabular-nums">
                    ±10% Trajectory Buffer
                  </span>
                </div>
                <h3 className="font-display font-bold text-lg text-foreground mb-3">
                  Buffer Absorbs the Miss
                </h3>

                {/* Visual Timeline Diagram */}
                <div className="p-3 rounded-[12px] bg-background/90 border border-foreground/30 font-mono text-[12px] mb-4 space-y-2 tabular-nums">
                  <div className="flex items-center justify-between text-foreground">
                    <span className="flex items-center gap-1"><CheckCircle2 className="size-3 text-foreground" /> D1</span>
                    <span>→</span>
                    <span className="flex items-center gap-1"><CheckCircle2 className="size-3 text-foreground" /> D2</span>
                    <span>→</span>
                    <span className="flex items-center gap-1"><CheckCircle2 className="size-3 text-foreground" /> D3</span>
                    <span>→</span>
                    <span className="flex items-center gap-1 font-bold"><Zap className="size-3 text-foreground" /> BUFFER</span>
                    <span>→</span>
                    <span className="text-foreground font-bold">D90 CONTINUES</span>
                  </div>
                </div>
              </div>

              <p className="text-[13px] text-muted-foreground leading-relaxed mt-2">
                Your ±10% flex days cushion occasional misses so you stay on pace to finish your goal without starting over.
              </p>
            </div>
          </TelemetryStaggerItem>
        </TelemetryStaggerContainer>
      </section>

      {/* -- SECTION: THE THREE PILLARS -- */}
      <section id="pillars-section" className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-12 sm:py-20 md:py-24">
        <div className="text-left max-w-2xl mb-8 sm:mb-12">
          <AtmosphericLift yOffset={14}>
            <p className="text-xs font-mono font-semibold text-muted-foreground tracking-widest uppercase mb-2">
              THE THREE PILLARS
            </p>
          </AtmosphericLift>

          <MysteriousClipReveal direction="horizontal" duration={0.8} showLaserGlint={true}>
            <h2 className="font-display font-bold text-2xl sm:text-4xl text-foreground tracking-tight text-left">
              Three rules that keep it sustainable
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
                        "font-mono font-bold text-2xl sm:text-3xl transition-[transform,color] duration-300 ease-out origin-left tabular-nums",
                        isHovered ? "scale-105 text-foreground" : isOtherHovered ? "scale-95 text-foreground/65" : "scale-100 text-foreground/85"
                      )}
                    >
                      {p.step}
                    </span>
                    <span className="text-[12px] font-mono px-2.5 py-0.5 rounded-full bg-muted/80 text-foreground border border-border whitespace-nowrap transition-colors duration-200">
                      {p.rule}
                    </span>
                  </div>

                  <div className="text-[12px] font-mono text-muted-foreground uppercase tracking-wider mb-1 transition-colors duration-200">
                    {p.eyebrow}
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
                    <p className="text-[12px] sm:text-[13px] text-foreground/80 font-medium">{p.why}</p>
                  </div>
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

      {/* -- DIRECT OBJECTION HANDLING -- */}
      <section className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 md:px-8 py-12 sm:py-16 text-left">
        <AtmosphericLift yOffset={24} duration={0.7}>
          <div className="p-6 sm:p-10 rounded-[20px] border border-foreground/15 dark:border-foreground/10 bg-card/75 backdrop-blur-xl shadow-elevated isolate kinetic-specular-box">
            <span className="text-xs font-mono font-semibold text-muted-foreground tracking-widest uppercase">
              THE CORE QUESTION
            </span>
            <MysteriousClipReveal direction="horizontal" duration={0.8} showLaserGlint={true} className="my-2 -mx-4 px-4">
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-foreground hanging-quote text-left">
                &ldquo;Why not just use a normal habit tracker?&rdquo;
              </h2>
            </MysteriousClipReveal>
            <div className="max-w-2xl text-[13px] sm:text-base text-muted-foreground leading-relaxed space-y-2 mt-4 text-left">
              <p className="text-foreground font-semibold text-base sm:text-lg font-display">
                Real consistency isn&apos;t an unbroken daily chain.
              </p>
              <p>
                A single missed day shouldn&apos;t erase weeks of effort. Kinetic builds in a ±10% buffer so life&apos;s disruptions don&apos;t derail your 90-day goal.
              </p>
            </div>
          </div>
        </AtmosphericLift>
      </section>

      {/* -- FINAL CALL TO ACTION -- */}
      <section className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 md:px-8 py-12 sm:py-20 md:py-24 text-center">
        <MysteriousClipReveal direction="center-out" duration={0.9} showLaserGlint={true} className="rounded-[20px]">
          <div className="relative isolate rounded-[20px] p-6 sm:p-12 md:p-14 border border-foreground/15 dark:border-foreground/10 bg-card/80 backdrop-blur-xl shadow-elevated overflow-hidden kinetic-specular-box">
            <AtmosphericLift yOffset={20} delay={0.15}>
              <div className="relative z-10 max-w-2xl mx-auto">
                <h2 className="font-display font-bold text-2xl sm:text-4xl text-foreground mt-2 mb-3 leading-tight">
                  One focus today. Steady progress over time.
                </h2>
                <p className="text-[13px] sm:text-base text-muted-foreground mb-6 sm:mb-8 leading-relaxed max-w-xl mx-auto">
                  Commit to one daily priority and protect your timeline with a ±10% safety buffer.
                </p>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                  <Magnetic>
                    <Button
                      variant="default"
                      data-cuelume-press="press"
                      data-cuelume-release="release"
                      data-cuelume-hover="tick"
                      onClick={() => navigate('/onboarding')}
                      className="w-full sm:w-auto min-h-[44px] h-11 sm:h-12 px-8 font-display text-xs sm:text-sm font-semibold bg-foreground text-background hover:bg-foreground/90 shadow-elevated active:scale-[0.96] rounded-[12px] group transition-transform whitespace-nowrap"
                    >
                      <span>Start My 90-Day Trajectory</span>
                      <ArrowRight className="size-4 ml-2 transition-transform duration-200 group-hover:translate-x-1.5" />
                    </Button>
                  </Magnetic>
                </div>
              </div>
            </AtmosphericLift>
          </div>
        </MysteriousClipReveal>
      </section>

      {/* -- MINIMALIST FOOTER -- */}
      <footer className="relative z-10 border-t border-border/50 py-10 bg-background/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 flex flex-col md:flex-row items-center justify-between gap-6">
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
  );
}

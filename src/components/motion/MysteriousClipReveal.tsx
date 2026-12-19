import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { TIS_EASINGS } from '@/lib/motion-tokens';

interface MysteriousClipRevealProps {
  children: React.ReactNode;
  delay?: number;
  duration?: number;
  direction?: 'horizontal' | 'vertical' | 'center-out';
  className?: string;
  showLaserGlint?: boolean;
}

export function MysteriousClipReveal({
  children,
  delay = 0,
  duration = 0.28,
  direction = 'horizontal',
  className = '',
  showLaserGlint = false,
}: MysteriousClipRevealProps) {
  const shouldReduce = useReducedMotion();

  if (shouldReduce) {
    return <div className={className}>{children}</div>;
  }

  const isHorizontal = direction === 'horizontal';
  const isCenterOut = direction === 'center-out';

  const initialClip = isCenterOut
    ? 'inset(0 50% 0 50%)'
    : isHorizontal
    ? 'inset(0 100% 0 0)'
    : 'inset(100% 0 0 0)';

  const animateClip = 'inset(0 0% 0 0)';

  return (
    <div className={`relative isolate overflow-x-clip ${className}`}>
      {/* Masked Content Layer */}
      <motion.div
        initial={{
          clipPath: initialClip,
          opacity: 0.12,
        }}
        whileInView={{
          clipPath: animateClip,
          opacity: 1,
        }}
        viewport={{ once: true, margin: '-6% 0px' }}
        transition={{
          duration,
          delay,
          ease: TIS_EASINGS.exitDecel,
        }}
      >
        {children}
      </motion.div>

      {/* Traveling Specular Laser Glint (GPU-composited transform translation) */}
      {showLaserGlint && !isCenterOut && (
        <motion.div
          aria-hidden="true"
          initial={
            isHorizontal
              ? { x: '0%', opacity: 0 }
              : { y: '0%', opacity: 0 }
          }
          whileInView={
            isHorizontal
              ? { x: '100%', opacity: [0, 1, 1, 0] }
              : { y: '100%', opacity: [0, 1, 1, 0] }
          }
          viewport={{ once: true, margin: '-6% 0px' }}
          transition={{
            duration,
            delay,
            ease: TIS_EASINGS.exitDecel,
            times: [0, 0.12, 0.88, 1],
          }}
          className="absolute inset-0 pointer-events-none z-30"
        >
          <div
            className={
              isHorizontal
                ? "h-full w-[1.5px] bg-gradient-to-b from-transparent via-foreground to-transparent"
                : "w-full h-[1.5px] bg-gradient-to-r from-transparent via-foreground to-transparent"
            }
          />
        </motion.div>
      )}

      {/* Bilateral Specular Glints for Center-Out Direction (GPU-composited transform translation) */}
      {showLaserGlint && isCenterOut && (
        <>
          <motion.div
            aria-hidden="true"
            initial={{ x: '0%', opacity: 0 }}
            whileInView={{ x: '-50%', opacity: [0, 1, 1, 0] }}
            viewport={{ once: true, margin: '-6% 0px' }}
            transition={{
              duration,
              delay,
              ease: TIS_EASINGS.exitDecel,
              times: [0, 0.12, 0.88, 1],
            }}
            className="absolute inset-0 flex justify-center pointer-events-none z-30"
          >
            <div className="h-full w-[1.5px] bg-gradient-to-b from-transparent via-foreground to-transparent" />
          </motion.div>
          <motion.div
            aria-hidden="true"
            initial={{ x: '0%', opacity: 0 }}
            whileInView={{ x: '50%', opacity: [0, 1, 1, 0] }}
            viewport={{ once: true, margin: '-6% 0px' }}
            transition={{
              duration,
              delay,
              ease: TIS_EASINGS.exitDecel,
              times: [0, 0.12, 0.88, 1],
            }}
            className="absolute inset-0 flex justify-center pointer-events-none z-30"
          >
            <div className="h-full w-[1.5px] bg-gradient-to-b from-transparent via-foreground to-transparent" />
          </motion.div>
        </>
      )}
    </div>
  );
}

import { useEffect, useRef } from 'react';

const DOTS_PER_STRAND = 7;
const TOTAL_DOTS = DOTS_PER_STRAND * 2;
const BASE_WIDTH = 31.8;
const BASE_HEIGHT = 60;
const SPREAD_Y = 47.6;
const AMPLITUDE_X = 8.5;
const BASE_SIZE = 4.6;
const MIN_SCALE = 0.85;
const MAX_SCALE = 1.35;
const MIN_OPACITY = 0;
const MAX_OPACITY = 1;
const DURATION_MS = 2600;
const PHASE_SPREAD = Math.PI * 1.3;

interface SpiralLoadingIconProps {
  className?: string;
  dotClassName?: string;
  label?: string;
  size?: number;
}

export function SpiralLoadingIcon({
  className,
  dotClassName = 'bg-[#22c55e]',
  label = 'Loading',
  size = 60,
}: SpiralLoadingIconProps) {
  const dotRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const scale = size / BASE_HEIGHT;
  const width = BASE_WIDTH * scale;
  const height = BASE_HEIGHT * scale;

  useEffect(() => {
    let frameId = 0;
    let startTime: number | null = null;

    const animate = (timestamp: number) => {
      startTime ??= timestamp;
      const progress = ((timestamp - startTime) % DURATION_MS) / DURATION_MS;
      const baseAngle = progress * Math.PI * 2;
      const dots = [];

      for (let strand = 0; strand < 2; strand++) {
        for (let i = 0; i < DOTS_PER_STRAND; i++) {
          const t = i / (DOTS_PER_STRAND - 1);
          const y = (0.5 - t) * SPREAD_Y * scale;
          const phase = baseAngle + t * PHASE_SPREAD + strand * Math.PI;
          const x = Math.sin(phase) * AMPLITUDE_X * scale;
          const z = Math.cos(phase);
          const depth = (z + 1) / 2;

          dots.push({
            index: strand * DOTS_PER_STRAND + i,
            x,
            y,
            z,
            scale: MIN_SCALE + depth * (MAX_SCALE - MIN_SCALE),
            opacity: MIN_OPACITY + depth * (MAX_OPACITY - MIN_OPACITY),
          });
        }
      }

      dots.sort((a, b) => a.z - b.z);

      dots.forEach((dot, zIndex) => {
        const el = dotRefs.current[dot.index];
        if (!el) return;

        const dotSize = BASE_SIZE * scale * dot.scale;
        el.style.width = `${dotSize}px`;
        el.style.height = `${dotSize}px`;
        el.style.opacity = `${dot.opacity}`;
        el.style.left = `${width / 2 + dot.x - dotSize / 2}px`;
        el.style.top = `${height / 2 + dot.y - dotSize / 2}px`;
        el.style.zIndex = `${zIndex}`;
      });

      frameId = requestAnimationFrame(animate);
    };

    frameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameId);
  }, [height, scale, width]);

  return (
    <div
      className={className}
      role='status'
      aria-label={label}
      style={{ width, height }}
    >
      <div className='relative h-full w-full'>
        {Array.from({ length: TOTAL_DOTS }, (_, index) => (
          <span
            key={index}
            ref={el => {
              dotRefs.current[index] = el;
            }}
            className={`absolute rounded-full will-change-[left,top,width,height,opacity] ${dotClassName}`}
          />
        ))}
      </div>
    </div>
  );
}

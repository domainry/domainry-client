import React, { useLayoutEffect, useRef, useState } from 'react';

import { useAnimationEnabled } from '../contexts/AnimationContext';
import { useTheme } from './ThemeContext';

interface ShinyTextProps {
  children: React.ReactNode;
  disabled?: boolean;
  speed?: number;
  steps?: number;
  className?: string;
  brightness?: number;
  pixelsPerSecond?: number;
}

const ShinyText: React.FC<ShinyTextProps> = ({
  children,
  disabled = false,
  speed = 2,
  steps = 48,
  className = '',
  brightness,
  pixelsPerSecond,
}) => {
  const animationEnabled = useAnimationEnabled();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const textRef = useRef<HTMLSpanElement>(null);
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);

  const shouldAnimate = !disabled && animationEnabled;
  useLayoutEffect(() => {
    if (!pixelsPerSecond) {
      setMeasuredWidth(null);
      return;
    }

    const element = textRef.current;
    if (!element) return;
    const updateWidth = () => {
      const nextWidth = Math.round(element.getBoundingClientRect().width);
      setMeasuredWidth(currentWidth => (currentWidth === nextWidth ? currentWidth : nextWidth));
    };
    updateWidth();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, [pixelsPerSecond]);

  const baseClasses = 'bg-clip-text inline-block';
  const animationClass = shouldAnimate ? 'animate-shine' : '';
  const measuredDuration =
    pixelsPerSecond && measuredWidth
      ? Math.min(5.5, Math.max(1.5, (measuredWidth * 1.75) / pixelsPerSecond))
      : speed;
  const measuredSteps =
    pixelsPerSecond && measuredWidth ? Math.max(36, Math.round(measuredDuration * 24)) : steps;

  const baseOpacity = brightness ?? (isDark ? 0.45 : 0.55);
  const baseColor = isDark
    ? `rgba(255, 255, 255, ${baseOpacity})`
    : `rgba(0, 0, 0, ${baseOpacity})`;
  const highlightColor = isDark
    ? 'rgba(0, 0, 0, 0.6)'
    : 'rgba(255, 255, 255, 0.75)';

  const gradientImage = `linear-gradient(to right, transparent 0%, ${highlightColor} 40%, ${highlightColor} 60%, transparent 100%)`;
  return (
    <span
      ref={textRef}
      className={`${baseClasses} ${animationClass} ${className}`}
      style={{
        backgroundColor: baseColor,
        backgroundImage: gradientImage,
        backgroundPosition: '-100% 0',
        backgroundRepeat: 'no-repeat',
        backgroundSize: '50% 200%',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        animationDuration: `${measuredDuration}s`,
        animationTimingFunction: pixelsPerSecond ? 'linear' : `steps(${measuredSteps}, end)`,
      }}
    >
      {children}
    </span>
  );
};

export default ShinyText;

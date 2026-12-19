import type { CSSProperties, ReactNode } from 'react';
import './index.less';

export interface ShinyTextProps {
  children: ReactNode;
  animated?: boolean;
  duration?: number;
  steps?: number;
  glowColor?: string;
  className?: string;
  contentClassName?: string;
  glowClassName?: string;
  style?: CSSProperties;
}

export function ShinyText({
  children,
  animated = true,
  duration = 2.4,
  steps = 28,
  glowColor,
  className,
  contentClassName,
  glowClassName,
  style,
}: ShinyTextProps) {
  const cssVars = {
    '--shiny-duration': `${duration}s`,
    '--shiny-steps': `${steps}`,
    ...(glowColor && { '--shiny-glow-color': glowColor }),
  } as CSSProperties;

  return (
    <span className={`shiny-text ${className || ''}`} style={{ ...cssVars, ...style }}>
      <span className={`shiny-text-content text-clear-700 ${contentClassName || ''}`}>
        {children}
      </span>
      {animated && (
        <span
          className={`shiny-text-glow text-clear-900 ${glowClassName || ''}`}
          aria-hidden='true'
        >
          {children}
        </span>
      )}
    </span>
  );
}

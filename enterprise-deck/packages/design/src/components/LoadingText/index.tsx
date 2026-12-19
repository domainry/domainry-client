import type { CSSProperties, ReactNode } from 'react';
import './index.less';

export interface LoadingTextProps {
  /**
   * The text or content to display before the dots
   * @default 'Loading'
   */
  children?: ReactNode;
  /**
   * Additional CSS class name
   */
  className?: string;
  /**
   * Inline styles
   */
  style?: CSSProperties;
  /**
   * Animation duration in seconds
   * @default 1.2
   */
  duration?: number;
  /**
   * Delay between each dot in seconds
   * @default 0.2
   */
  delay?: number;
}

export function LoadingText({
  children = 'Loading',
  className,
  style,
  duration = 1.2,
  delay = 0.2,
}: LoadingTextProps) {
  const cssVars = {
    '--loading-text-duration': `${duration}s`,
  } as CSSProperties;

  return (
    <span className={className} style={{ ...cssVars, ...style }}>
      {children}
      <span className='loading-text-dots'>
        <span
          className='loading-text-dot'
          style={{
            animationDelay: '0s',
          }}
        >
          .
        </span>
        <span
          className='loading-text-dot'
          style={{
            animationDelay: `${delay}s`,
          }}
        >
          .
        </span>
        <span
          className='loading-text-dot'
          style={{
            animationDelay: `${delay * 2}s`,
          }}
        >
          .
        </span>
      </span>
    </span>
  );
}

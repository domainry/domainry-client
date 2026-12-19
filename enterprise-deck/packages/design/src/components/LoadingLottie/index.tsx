import type { CSSProperties } from 'react';
import darkWebp from './dark.webp';
import lightWebp from './light.webp';

export interface LoadingLottieProps {
  theme?: 'light' | 'dark';
  className?: string;
  style?: CSSProperties;
}

const SPIN_STYLE: CSSProperties = {
  animation: 'loading-lottie-spin 1s cubic-bezier(0.167,0.167,0.833,0.833) infinite',
};

export function LoadingLottie({ theme = 'dark', className, style }: LoadingLottieProps) {
  return (
    <img
      src={theme === 'dark' ? darkWebp : lightWebp}
      className={className}
      style={{ ...SPIN_STYLE, ...style }}
      alt=''
      aria-hidden='true'
    />
  );
}

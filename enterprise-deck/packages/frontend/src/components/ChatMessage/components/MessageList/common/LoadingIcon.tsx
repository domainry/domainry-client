import React from 'react';

import { useTheme } from '@/components/ThemeContext';

interface LoadingIconProps {
  className?: string;
  style?: React.CSSProperties;
}

export const LoadingIcon: React.FC<LoadingIconProps> = ({ className, style }) => {
  const { theme } = useTheme();
  const color = theme === 'dark' ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.65)';

  return (
    <span
      className={`inline-flex items-center justify-center ${className ?? ''}`}
      style={style}
      aria-hidden='true'
    >
      <span
        className='inline-block rounded-full animate-spin-slow'
        style={{
          width: '75%',
          height: '75%',
          background: `conic-gradient(from 200deg, ${color.replace(/[\d.]+\)$/, '0.25)')}, ${color} 92%, transparent 92%)`,
          mask: 'radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 1.5px))',
          WebkitMask:
            'radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 1.5px))',
        }}
      />
    </span>
  );
};

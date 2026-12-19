import React from 'react';

export interface AiDarkColorIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const AiDarkColorIcon: React.FC<AiDarkColorIconProps> = ({
  size = 24,
  className = '',
  ...props
}) => {
  const sizeProps =
    typeof size === 'number' ? { width: size, height: size } : { width: size, height: size };

  return (
    <svg
      className={className}
      {...sizeProps}
      xmlns='http://www.w3.org/2000/svg'
      fill='none'
      viewBox='0 0 24 24'
      {...props}
    >
      <path
        fill='url(#ai-dark-color-paint0_linear_558_638)'
        d='M4.63 16.737A2.631 2.631 0 1 0 4.632 22a2.631 2.631 0 0 0 0-5.263M11.214 2a.92.92 0 0 0-.906.752l-.968 5.12A1.84 1.84 0 0 1 7.87 9.34l-5.12.968a.922.922 0 0 0 0 1.81l5.12.969a1.84 1.84 0 0 1 1.468 1.468l.968 5.119a.922.922 0 0 0 1.81 0l.969-5.12a1.84 1.84 0 0 1 1.468-1.467l5.12-.969a.921.921 0 0 0 0-1.81l-5.12-.968a1.84 1.84 0 0 1-1.468-1.469l-.968-5.12a.92.92 0 0 0-.905-.751M4.63 18.315a1.053 1.053 0 1 1-.002 2.107 1.053 1.053 0 0 1 .002-2.107M19.369 2a.79.79 0 0 0-.79.79v1.052h-1.052a.789.789 0 1 0 0 1.578h1.053v1.054a.79.79 0 0 0 1.578 0V5.42h1.054a.79.79 0 0 0 0-1.578h-1.054V2.789a.79.79 0 0 0-.79-.789'
      />
      <defs>
        <linearGradient
          id='ai-dark-color-paint0_linear_558_638'
          x1='19.369'
          x2='3.759'
          y1='13.843'
          y2='12.594'
          gradientUnits='userSpaceOnUse'
        >
          <stop stopColor='#01c45b' />
          <stop offset='.424' stopColor='#01c45b' />
          <stop offset='.892' stopColor='#cafaff' />
          <stop offset='1' stopColor='#e8fe6e' />
        </linearGradient>
      </defs>
    </svg>
  );
};

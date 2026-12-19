import React from 'react';

export interface AiDarkIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const AiDarkIcon: React.FC<AiDarkIconProps> = ({ size = 24, className = '', ...props }) => {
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
        fill='currentColor'
        d='M4.63 16.737A2.631 2.631 0 1 0 4.632 22a2.631 2.631 0 0 0 0-5.263M11.214 2a.92.92 0 0 0-.905.752l-.97 5.12A1.84 1.84 0 0 1 7.872 9.34l-5.12.968a.922.922 0 0 0 0 1.81l5.12.969a1.84 1.84 0 0 1 1.468 1.468l.969 5.119a.92.92 0 0 0 .905.752.92.92 0 0 0 .905-.752l.968-5.12a1.84 1.84 0 0 1 1.469-1.467l5.119-.969a.921.921 0 0 0 0-1.81l-5.12-.968a1.84 1.84 0 0 1-1.468-1.469l-.968-5.12a.924.924 0 0 0-.905-.751M4.63 18.315a1.053 1.053 0 1 1-.001 2.107 1.053 1.053 0 0 1 0-2.107M19.369 2a.79.79 0 0 0-.789.79v1.052h-1.053a.789.789 0 1 0 0 1.578h1.053v1.054a.79.79 0 0 0 1.578 0V5.42h1.054a.79.79 0 0 0 0-1.578h-1.054V2.789A.79.79 0 0 0 19.37 2'
      />
      <defs>
        <linearGradient
          id='ai-dark-paint0_linear_9457_1909'
          x1='19.369'
          x2='3.759'
          y1='13.843'
          y2='12.594'
          gradientUnits='userSpaceOnUse'
        >
          <stop stopColor='currentColor' />
          <stop offset='.424' stopColor='currentColor' />
          <stop offset='.892' stopColor='currentColor' />
          <stop offset='1' stopColor='currentColor' />
        </linearGradient>
      </defs>
    </svg>
  );
};

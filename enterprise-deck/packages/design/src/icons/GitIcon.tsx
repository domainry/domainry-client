import React from 'react';

export interface GitIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const GitIcon: React.FC<GitIconProps> = ({ size = 24, className = '', ...props }) => {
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
      <g clipPath='url(#git-clip0_9457_1941)'>
        <path
          fill='currentColor'

          d='M11.299.79a.99.99 0 0 1 1.401 0L23.21 11.3a.99.99 0 0 1 0 1.401L12.7 23.21a.99.99 0 0 1-1.401 0L.79 12.7a.99.99 0 0 1 0-1.401L7.92 4.17l2.201 2.201a1.993 1.993 0 0 0 1.063 2.501v6.303A1.999 1.999 0 0 0 12 19a2 2 0 0 0 .816-3.825V9.068l2.235 2.235a1.98 1.98 0 0 0 3.255 2.098 1.982 1.982 0 0 0-2.099-3.254l-2.352-2.353a2 2 0 0 0-2.6-2.6l-2.18-2.18z'
        />
      </g>
      <defs>
        <clipPath id='git-clip0_9457_1941'>
          <path fill='currentColor' d='M0 0h24v24H0z' />
        </clipPath>
      </defs>
    </svg>
  );
};

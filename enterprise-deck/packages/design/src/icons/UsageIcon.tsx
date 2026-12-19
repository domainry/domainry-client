import React from 'react';

export interface UsageIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const UsageIcon: React.FC<UsageIconProps> = ({ size = 24, className = '', ...props }) => {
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
      <g fill='currentColor' clipPath='url(#usage-clip0_357_880)'>
        <path d='M3.875 20c0 .069.056.125.125.125h17.375a.5.5 0 0 1 .5.5v.75a.5.5 0 0 1-.5.5H4A1.875 1.875 0 0 1 2.125 20V2.625a.5.5 0 0 1 .5-.5h.75a.5.5 0 0 1 .5.5z' />
        <path d='M10.875 16.375a.5.5 0 0 1-.5.5h-3.75a.5.5 0 0 1-.5-.5v-.75a.5.5 0 0 1 .5-.5h3.75a.5.5 0 0 1 .5.5zM14.875 11.375a.5.5 0 0 1-.5.5h-7.75a.5.5 0 0 1-.5-.5v-.75a.5.5 0 0 1 .5-.5h7.75a.5.5 0 0 1 .5.5zM18.875 6.375a.5.5 0 0 1-.5.5H6.625a.5.5 0 0 1-.5-.5v-.75a.5.5 0 0 1 .5-.5h11.75a.5.5 0 0 1 .5.5z' />
      </g>
      <defs>
        <clipPath id='usage-clip0_357_880'>
          <path fill='currentColor' d='M0 0h24v24H0z' />
        </clipPath>
      </defs>
    </svg>
  );
};

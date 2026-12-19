import React from 'react';

export interface CenterFillIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CenterFillIcon: React.FC<CenterFillIconProps> = ({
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
      <rect
        width='18.25'
        height='18.25'
        x='2.875'
        y='21.125'
        stroke='currentColor'
        strokeWidth='1.75'
        rx='1.125'
        transform='rotate(-90 2.875 21.125)'
      />
      <rect width='14' height='6' fill='currentColor' rx='.2' transform='matrix(0 -1 -1 0 15 19)' />
    </svg>
  );
};

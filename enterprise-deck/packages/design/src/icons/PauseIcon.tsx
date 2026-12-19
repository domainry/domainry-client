import React from 'react';

export interface PauseIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const PauseIcon: React.FC<PauseIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M17 3.5a.5.5 0 0 1 .5-.5h1a.5.5 0 0 1 .5.5v17a.5.5 0 0 1-.5.5h-1a.5.5 0 0 1-.5-.5zM5 3.5a.5.5 0 0 1 .5-.5h1a.5.5 0 0 1 .5.5v17a.5.5 0 0 1-.5.5h-1a.5.5 0 0 1-.5-.5z'
      />
    </svg>
  );
};

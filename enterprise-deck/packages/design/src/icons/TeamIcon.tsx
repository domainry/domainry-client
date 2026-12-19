import React from 'react';

export interface TeamIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TeamIcon: React.FC<TeamIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M7.9 13a6.3 6.3 0 0 1 6.3 6.3.8.8 0 0 1-1.6 0 4.701 4.701 0 0 0-9.4 0 .8.8 0 0 1-1.6 0A6.3 6.3 0 0 1 7.9 13M16.6 13a6.3 6.3 0 0 1 6.3 6.3.8.8 0 1 1-1.6 0 4.7 4.7 0 0 0-5.961-4.53.8.8 0 1 1-.428-1.541A6.3 6.3 0 0 1 16.6 13'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M7.9 3.6a4.1 4.1 0 1 1 0 8.202 4.1 4.1 0 0 1 0-8.201m0 1.6a2.5 2.5 0 1 0 .001 5 2.5 2.5 0 0 0 0-5M16.6 4.6a3.6 3.6 0 1 1 0 7.201 3.6 3.6 0 0 1 0-7.2m0 1.6a2 2 0 1 0 0 4 2 2 0 0 0 0-4'
        clipRule='evenodd'
      />
    </svg>
  );
};

import React from 'react';

export interface JumpIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const JumpIcon: React.FC<JumpIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M18.2 5a.8.8 0 0 1 .8.8v7.6a.8.8 0 1 1-1.6 0V7.73L6.065 19.065a.8.8 0 1 1-1.13-1.13L16.27 6.6H10.6a.8.8 0 0 1 0-1.6z'
      />
    </svg>
  );
};

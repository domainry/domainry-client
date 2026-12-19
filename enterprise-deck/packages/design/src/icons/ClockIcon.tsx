import React from 'react';

export interface ClockIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ClockIcon: React.FC<ClockIconProps> = ({ size = 24, className = '', ...props }) => {
  const sizeProps =
    typeof size === 'number' ? { width: size, height: size } : { width: size, height: size };

  return (
    <svg
      className={className}
      {...sizeProps}
      xmlns='http://www.w3.org/2000/svg'
      fill='none'
      viewBox='0 0 16 16'
      {...props}
    >
      <path
        fill='currentColor'
        d='M8 4.133c.294 0 .532.24.532.534V8a.53.53 0 0 1-.156.377L6.71 10.044a.533.533 0 1 1-.754-.754l1.471-1.472a.13.13 0 0 0 .04-.094V4.667c0-.295.238-.534.532-.534'
      />
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M8 1.467a6.533 6.533 0 1 1 0 13.066A6.533 6.533 0 0 1 8 1.467m0 1.066a5.467 5.467 0 1 0 0 10.934A5.467 5.467 0 0 0 8 2.533'
        clipRule='evenodd'
      />
    </svg>
  );
};

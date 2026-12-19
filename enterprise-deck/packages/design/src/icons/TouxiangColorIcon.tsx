import React from 'react';

export interface TouxiangColorIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TouxiangColorIcon: React.FC<TouxiangColorIconProps> = ({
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
      viewBox='0 0 16 16'
      {...props}
    >
      <circle cx='8' cy='8' r='7.6' fill='#6474bd' stroke='#fff' strokeWidth='.8' />
      <circle cx='8' cy='6.117' r='2.353' fill='#fff' />
      <path
        fill='#fff'
        d='M8.04 9.882c3.045 0 5.57 1.456 6.037 3.361A7.98 7.98 0 0 1 8.04 16 7.98 7.98 0 0 1 2 13.243c.468-1.905 2.993-3.361 6.04-3.361'
      />
    </svg>
  );
};

import React from 'react';

export interface JSIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const JSIcon: React.FC<JSIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M10.567 15.076q0 1.908-1.206 3.024-1.206 1.098-3.294 1.098-2.07 0-3.294-1.116-1.206-1.134-1.206-3.042h2.7q0 .828.486 1.332.486.486 1.314.486t1.314-.468q.486-.486.486-1.314V8.38h-2.97V5.86h5.67zm6.797-9.396q2.016 0 3.186 1.008 1.188.99 1.188 2.682h-2.7q0-.63-.45-.99-.432-.36-1.26-.36-.774 0-1.188.36-.414.342-.414.99 0 .576.324.99.341.396.954.54l1.404.324q1.746.396 2.646 1.44.9 1.026.9 2.628 0 1.152-.576 2.034-.558.882-1.584 1.368-1.008.486-2.394.486t-2.412-.468-1.584-1.314-.558-1.998h2.7q0 .666.504 1.062.522.378 1.404.378.846 0 1.314-.378.486-.378.486-1.044 0-.576-.36-.99t-1.007-.558l-1.333-.306q-1.674-.396-2.61-1.458-.918-1.08-.918-2.628 0-1.152.522-1.998.54-.864 1.512-1.332t2.304-.468'
      />
    </svg>
  );
};

import React from 'react';

export interface TSIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TSIcon: React.FC<TSIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M17.364 5.68q2.015 0 3.186 1.008 1.188.99 1.188 2.682h-2.7q0-.63-.45-.99-.432-.36-1.26-.36-.774 0-1.188.36-.414.342-.414.99 0 .576.324.99.342.396.954.54l1.404.324q1.746.396 2.646 1.44.9 1.026.9 2.628 0 1.152-.576 2.034-.558.882-1.584 1.368-1.008.486-2.394.486t-2.412-.468q-1.027-.468-1.584-1.314t-.558-1.998h2.7q0 .666.504 1.062.522.378 1.404.378.846 0 1.314-.378.486-.378.486-1.044 0-.576-.36-.99t-1.008-.558l-1.332-.306q-1.674-.396-2.61-1.458-.918-1.08-.918-2.628 0-1.152.522-1.998.54-.864 1.512-1.332t2.303-.468m-6.077 2.7h-3.33V19h-2.7V8.38h-3.33V5.86h9.36z'
      />
    </svg>
  );
};

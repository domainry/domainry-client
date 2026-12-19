import React from 'react';

export interface SelectIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SelectIcon: React.FC<SelectIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M14.001 3a.8.8 0 0 1 0 1.6h-7.2a2.2 2.2 0 0 0-2.2 2.2v10.4a2.2 2.2 0 0 0 2.2 2.2h10.4a2.2 2.2 0 0 0 2.2-2.2V12a.8.8 0 0 1 1.6 0v5.2a3.8 3.8 0 0 1-3.8 3.8h-10.4A3.8 3.8 0 0 1 3 17.2V6.8a3.8 3.8 0 0 1 3.8-3.8z'
      />
      <path
        fill='currentColor'
        d='M19.634 4.835a.8.8 0 0 1 1.132 1.13l-7.493 7.494a1.8 1.8 0 0 1-2.546 0l-2.993-2.993a.8.8 0 0 1 1.131-1.131l2.993 2.993a.2.2 0 0 0 .284 0z'
      />
    </svg>
  );
};

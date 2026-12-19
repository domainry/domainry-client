import React from 'react';

export interface DownIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DownIcon: React.FC<DownIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M19.5665 11.5656C19.8789 11.2532 19.8789 10.7471 19.5665 10.4347L12.5665 3.43472C12.254 3.12236 11.748 3.12232 11.4356 3.43472L4.43561 10.4347C4.12321 10.7471 4.12325 11.2532 4.43561 11.5656C4.74803 11.878 5.25405 11.878 5.56647 11.5656L11.2012 5.93082L11.2012 20.0002C11.2012 20.442 11.5592 20.7999 12.001 20.8C12.4429 20.8 12.8008 20.442 12.8008 20.0002L12.8008 5.93082L18.4356 11.5656C18.748 11.878 19.254 11.878 19.5665 11.5656Z'
        fill='currentColor'

      />
    </svg>
  );
};

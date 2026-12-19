import React from 'react';

export interface UpIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const UpIcon: React.FC<UpIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M19.5665 12.4344C19.8789 12.7468 19.8789 13.2528 19.5665 13.5652L12.5665 20.5652C12.254 20.8776 11.748 20.8776 11.4356 20.5652L4.43561 13.5652C4.12321 13.2528 4.12325 12.7468 4.43561 12.4344C4.74803 12.122 5.25405 12.122 5.56647 12.4344L11.2012 18.0692L11.2012 3.99982C11.2012 3.55801 11.5592 3.20005 12.001 3.20001C12.4429 3.20001 12.8008 3.55799 12.8008 3.99982L12.8008 18.0692L18.4356 12.4344C18.748 12.122 19.254 12.122 19.5665 12.4344Z'
        fill='currentColor'

      />
    </svg>
  );
};

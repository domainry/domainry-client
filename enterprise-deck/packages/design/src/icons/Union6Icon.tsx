import React from 'react';

export interface Union6IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Union6Icon: React.FC<Union6IconProps> = ({ size = 24, className = '', ...props }) => {
  const sizeProps =
    typeof size === 'number' ? { width: size, height: size } : { width: size, height: size };

  return (
    <svg
      className={className}
      {...sizeProps}
      xmlns='http://www.w3.org/2000/svg'
      fill='none'
      viewBox='0 0 18 16'
      {...props}
    >
      <path
        fill='currentColor'
        d='M4.8 14a.8.8 0 0 0 0 1.6h12.4a.8.8 0 0 0 0-1.6zM10 7a.8.8 0 0 0 0 1.6h7.2a.8.8 0 0 0 0-1.6zM.8 0a.8.8 0 0 0 0 1.6h16.4a.8.8 0 0 0 0-1.6z'
      />
    </svg>
  );
};

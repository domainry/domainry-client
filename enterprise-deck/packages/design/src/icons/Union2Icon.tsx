import React from 'react';

export interface Union2IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Union2Icon: React.FC<Union2IconProps> = ({ size = 24, className = '', ...props }) => {
  const sizeProps =
    typeof size === 'number' ? { width: size, height: size } : { width: size, height: size };

  return (
    <svg
      className={className}
      {...sizeProps}
      xmlns='http://www.w3.org/2000/svg'
      fill='none'
      viewBox='0 0 18 18'
      {...props}
    >
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M14.2 0A3.8 3.8 0 0 1 18 3.8v10.4a3.8 3.8 0 0 1-3.8 3.8H3.8A3.8 3.8 0 0 1 0 14.2V3.8A3.8 3.8 0 0 1 3.8 0zM9.8 16.4h4.4a2.2 2.2 0 0 0 2.2-2.2V3.8a2.2 2.2 0 0 0-2.2-2.2H9.8zm-6-14.8a2.2 2.2 0 0 0-2.2 2.2v10.4a2.2 2.2 0 0 0 2.2 2.2h4.4V1.6z'
        clipRule='evenodd'
      />
    </svg>
  );
};

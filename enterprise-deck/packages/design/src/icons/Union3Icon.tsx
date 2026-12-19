import React from 'react';

export interface Union3IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Union3Icon: React.FC<Union3IconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M17.2 14a.8.8 0 0 1 0 1.6H.8a.8.8 0 0 1 0-1.6zM17.2 7a.8.8 0 0 1 0 1.6H.8A.8.8 0 0 1 .8 7zM17.2 0a.8.8 0 0 1 0 1.6H.8A.8.8 0 0 1 .8 0z'
      />
    </svg>
  );
};

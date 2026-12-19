import React from 'react';

export interface Union5IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Union5Icon: React.FC<Union5IconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M15.2 14a.8.8 0 0 1 0 1.6H2.8a.8.8 0 0 1 0-1.6zM12.6 7a.8.8 0 0 1 0 1.6H5.4a.8.8 0 1 1 0-1.6zM17.2 0a.8.8 0 0 1 0 1.6H.8A.8.8 0 0 1 .8 0z'
      />
    </svg>
  );
};

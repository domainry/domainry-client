import React from 'react';

export interface LoginIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const LoginIcon: React.FC<LoginIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M17.2 3A3.8 3.8 0 0 1 21 6.8v10.4a3.8 3.8 0 0 1-3.8 3.8H6.8A3.8 3.8 0 0 1 3 17.2V16a.8.8 0 0 1 1.6 0v1.2a2.2 2.2 0 0 0 2.2 2.2h10.4a2.2 2.2 0 0 0 2.2-2.2V6.8a2.2 2.2 0 0 0-2.2-2.2H6.8a2.2 2.2 0 0 0-2.2 2.2V8A.8.8 0 0 1 3 8V6.8A3.8 3.8 0 0 1 6.8 3z'
      />
      <path
        fill='currentColor'

        d='M9.635 6.435a.8.8 0 0 1 1.13 0l5 5a.8.8 0 0 1 0 1.13l-5 5a.8.8 0 1 1-1.13-1.13L13.27 12.8H2.8a.8.8 0 0 1 0-1.6h10.47L9.635 7.565a.8.8 0 0 1 0-1.13'
      />
    </svg>
  );
};

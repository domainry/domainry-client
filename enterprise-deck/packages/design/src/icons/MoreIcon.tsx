import React from 'react';

export interface MoreIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const MoreIcon: React.FC<MoreIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M5.40332 10.4004C6.28697 10.4004 7.00389 11.1164 7.00391 12C7.00391 12.8837 6.28698 13.5996 5.40332 13.5996C4.51984 13.5994 3.80371 12.8835 3.80371 12C3.80372 11.1165 4.51985 10.4006 5.40332 10.4004Z'
        fill='currentColor'

      />
      <path
        d='M11.9996 10.4004C12.8833 10.4004 13.6002 11.1164 13.6002 12C13.6002 12.8837 12.8833 13.5996 11.9996 13.5996C11.1161 13.5994 10.4 12.8835 10.4 12C10.4 11.1165 11.1161 10.4006 11.9996 10.4004Z'
        fill='currentColor'

      />
      <path
        d='M18.598 10.4004C19.4817 10.4004 20.1986 11.1164 20.1986 12C20.1986 12.8837 19.4817 13.5996 18.598 13.5996C17.7146 13.5994 16.9984 12.8835 16.9984 12C16.9985 11.1165 17.7146 10.4006 18.598 10.4004Z'
        fill='currentColor'

      />
    </svg>
  );
};

import React from 'react';

export interface IncreaseIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const IncreaseIcon: React.FC<IncreaseIconProps> = ({
  size = 24,
  className = '',
  ...props
}) => {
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
        d='M11.9951 3C12.4369 3 12.7948 3.35806 12.7949 3.7998V11.1953H20.2002C20.642 11.1954 21 11.5533 21 11.9951C20.9998 12.4368 20.6419 12.7949 20.2002 12.7949H12.7949V20.2002C12.7947 20.6418 12.4368 21 11.9951 21C11.5534 21 11.1955 20.6418 11.1953 20.2002V12.7949H3.7998C3.35826 12.7947 3.00017 12.4367 3 11.9951C3 11.5534 3.35816 11.1955 3.7998 11.1953H11.1953V3.7998C11.1954 3.35806 11.5534 3 11.9951 3Z'
        fill='currentColor'

      />
    </svg>
  );
};

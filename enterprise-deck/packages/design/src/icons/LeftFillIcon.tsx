import React from 'react';

export interface LeftFillIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const LeftFillIcon: React.FC<LeftFillIconProps> = ({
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
        fill='currentColor'

        fillRule='evenodd'
        clipRule='evenodd'
        d='M18.2002 4.2002C20.2987 4.20041 22 5.90145 22 8V16.4004C21.9998 18.4988 20.2986 20.2 18.2002 20.2002H5.7998C3.70125 20.2002 2.00021 18.4989 2 16.4004V8C2 5.90132 3.70112 4.2002 5.7998 4.2002H18.2002ZM8.60352 18.5996H18.2002C19.4149 18.5994 20.3992 17.6151 20.3994 16.4004V8C20.3994 6.7851 19.415 5.80001 18.2002 5.7998H8.60352V18.5996ZM5.7998 5.7998C4.58478 5.7998 3.59961 6.78497 3.59961 8V16.4004C3.59982 17.6152 4.58491 18.5996 5.7998 18.5996H7.00391V5.7998H5.7998Z'
      />
    </svg>
  );
};

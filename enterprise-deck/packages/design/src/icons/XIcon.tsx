import React from 'react';

export interface XIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const XIcon: React.FC<XIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M10.673 14.357 14.853 20H21l-6.9-9.313L19.842 4h-2.327l-4.493 5.232L9.146 4H3l6.595 8.902L3.5 20h2.327zm5.059 3.865L6.512 5.778h1.756l9.22 12.444z'
      />
    </svg>
  );
};

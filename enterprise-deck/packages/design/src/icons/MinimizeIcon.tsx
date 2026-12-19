import React from 'react';

export interface MinimizeIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const MinimizeIcon: React.FC<MinimizeIconProps> = ({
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
        d='M19.4 16.2V6.8a2.2 2.2 0 0 0-2.2-2.2H7.8a.8.8 0 1 1 0-1.6h9.4A3.8 3.8 0 0 1 21 6.8v9.4a.8.8 0 0 1-1.6 0'
      />
      <path
        fill='currentColor'
        d='M16.4 9.4a1.8 1.8 0 0 0-1.8-1.8H6.4a1.8 1.8 0 0 0-1.8 1.8v8.2a1.8 1.8 0 0 0 1.8 1.8h8.2a1.8 1.8 0 0 0 1.8-1.8zm1.6 8.2a3.4 3.4 0 0 1-3.4 3.4H6.4A3.4 3.4 0 0 1 3 17.6V9.4A3.4 3.4 0 0 1 6.4 6h8.2A3.4 3.4 0 0 1 18 9.4z'
      />
    </svg>
  );
};

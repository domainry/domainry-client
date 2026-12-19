import React from 'react';

export interface NotSelectableIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const NotSelectableIcon: React.FC<NotSelectableIconProps> = ({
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
        d='M17.2 3A3.8 3.8 0 0 1 21 6.8v10.4a3.8 3.8 0 0 1-3.8 3.8H6.8A3.8 3.8 0 0 1 3 17.2V6.8A3.8 3.8 0 0 1 6.8 3zm-8.7 8.2a.8.8 0 1 0 0 1.6h7a.8.8 0 1 0 0-1.6z'
        clipRule='evenodd'
      />
    </svg>
  );
};

import React from 'react';

export interface AllProductsIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const AllProductsIcon: React.FC<AllProductsIconProps> = ({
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
      viewBox='0 0 16 16'
      {...props}
    >
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M4.5 8.767a2.733 2.733 0 1 1 0 5.466 2.733 2.733 0 0 1 0-5.466m0 1.133a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2M11.5 8.767a2.733 2.733 0 1 1 0 5.466 2.733 2.733 0 0 1 0-5.466m0 1.133a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2M4.5 1.767a2.733 2.733 0 1 1 0 5.466 2.733 2.733 0 0 1 0-5.466m0 1.133a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2M11.5 1.767a2.733 2.733 0 1 1 0 5.466 2.733 2.733 0 0 1 0-5.466m0 1.133a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2'
        clipRule='evenodd'
      />
    </svg>
  );
};

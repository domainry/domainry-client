import React from 'react';

export interface SlidesIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SlidesIcon: React.FC<SlidesIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M18 19.4a.8.8 0 1 1 0 1.6H6a.8.8 0 0 1 0-1.6zM16.204 7.367a.8.8 0 1 1 1.192 1.067l-2.843 3.18a1.8 1.8 0 0 1-2.662.024l-.965-1.041a.2.2 0 0 0-.288-.005l-2.871 2.874a.801.801 0 0 1-1.133-1.131l2.872-2.874a1.8 1.8 0 0 1 2.594.049l.965 1.04a.2.2 0 0 0 .295-.002z'
      />
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M18.2 3A3.8 3.8 0 0 1 22 6.8V14a3.8 3.8 0 0 1-3.8 3.8H5.8A3.8 3.8 0 0 1 2 14V6.8A3.8 3.8 0 0 1 5.8 3zM5.8 4.6a2.2 2.2 0 0 0-2.2 2.2V14a2.2 2.2 0 0 0 2.2 2.2h12.4a2.2 2.2 0 0 0 2.2-2.2V6.8a2.2 2.2 0 0 0-2.2-2.2z'
        clipRule='evenodd'
      />
    </svg>
  );
};

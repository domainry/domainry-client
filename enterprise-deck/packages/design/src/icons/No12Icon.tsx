import React from 'react';

export interface No12IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const No12Icon: React.FC<No12IconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M13.55 7.7c1.063 0 1.601 1.278.86 2.038l-.908.93a3.18 3.18 0 0 1 1.598 2.768c0 1.728-1.373 3.163-3.107 3.164-1.616 0-2.918-1.248-3.088-2.816a.8.8 0 1 1 1.59-.172c.086.797.74 1.388 1.498 1.388.813 0 1.507-.682 1.507-1.565 0-.77-.528-1.387-1.202-1.533l-.033.036a.8.8 0 0 1-1.146-1.118l1.483-1.52h-2.415a.8.8 0 1 1 0-1.6z'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M12 2c5.523 0 10 4.477 10 10s-4.477 10-10 10S2 17.523 2 12 6.477 2 12 2m0 1.6a8.4 8.4 0 1 0 .001 16.801A8.4 8.4 0 0 0 12 3.6'
        clipRule='evenodd'
      />
    </svg>
  );
};

import React from 'react';

export interface ArrowLeftIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ArrowLeftIcon: React.FC<ArrowLeftIconProps> = ({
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
        d='M15.5655 6.56543C15.8779 6.25301 15.8779 5.74699 15.5655 5.43457C15.2531 5.12215 14.7471 5.12215 14.4346 5.43457L8.43463 11.4346C8.12221 11.747 8.12221 12.253 8.43463 12.5654L14.4346 18.5654C14.7471 18.8778 15.2531 18.8778 15.5655 18.5654C15.8779 18.253 15.8779 17.747 15.5655 17.4346L10.1309 12L15.5655 6.56543Z'
        fill='currentColor'

      />
    </svg>
  );
};

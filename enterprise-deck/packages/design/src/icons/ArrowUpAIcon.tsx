import React from 'react';

export interface ArrowUpAIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ArrowUpAIcon: React.FC<ArrowUpAIconProps> = ({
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
        d='M17.4345 15.5654C17.7469 15.8778 18.253 15.8778 18.5654 15.5654C18.8778 15.253 18.8778 14.747 18.5654 14.4346L12.5654 8.43457C12.2529 8.12215 11.7469 8.12215 11.4345 8.43457L5.43451 14.4346C5.12209 14.747 5.12209 15.253 5.43451 15.5654C5.74693 15.8778 6.25295 15.8778 6.56537 15.5654L11.9999 10.1309L17.4345 15.5654Z'
        fill='currentColor'

      />
    </svg>
  );
};

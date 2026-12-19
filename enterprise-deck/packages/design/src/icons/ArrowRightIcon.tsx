import React from 'react';

export interface ArrowRightIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ArrowRightIcon: React.FC<ArrowRightIconProps> = ({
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
        d='M8.43451 6.56543C8.12209 6.25301 8.12209 5.74699 8.43451 5.43457C8.74693 5.12215 9.25295 5.12215 9.56537 5.43457L15.5654 11.4346C15.8778 11.747 15.8778 12.253 15.5654 12.5654L9.56537 18.5654C9.25295 18.8778 8.74693 18.8778 8.43451 18.5654C8.12209 18.253 8.12209 17.747 8.43451 17.4346L13.8691 12L8.43451 6.56543Z'
        fill='currentColor'

      />
    </svg>
  );
};

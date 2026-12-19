import React from 'react';

export interface RadioCheckIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const RadioCheckIcon: React.FC<RadioCheckIconProps> = ({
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
        d='M12 2c5.523 0 10 4.477 10 10s-4.477 10-10 10S2 17.523 2 12 6.477 2 12 2m6.05 5.419a.8.8 0 0 0-1.131.031l-6.854 7.234a.2.2 0 0 1-.29 0L7.081 11.84a.8.8 0 0 0-1.162 1.1l2.694 2.844a1.8 1.8 0 0 0 2.614 0L18.08 8.55a.8.8 0 0 0-.031-1.131'
        clipRule='evenodd'
      />
    </svg>
  );
};

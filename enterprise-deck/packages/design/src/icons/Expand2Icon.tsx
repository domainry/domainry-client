import React from 'react';

export interface Expand2IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Expand2Icon: React.FC<Expand2IconProps> = ({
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

        d='M16.435 14.82a.8.8 0 1 1 1.13 1.131l-4.293 4.293a1.8 1.8 0 0 1-2.545 0L6.434 15.95a.8.8 0 1 1 1.131-1.13l4.293 4.292a.2.2 0 0 0 .284 0zM10.727 4.527a1.8 1.8 0 0 1 2.545 0l4.293 4.293a.8.8 0 1 1-1.13 1.131l-4.293-4.293a.2.2 0 0 0-.284 0L7.565 9.951a.8.8 0 1 1-1.13-1.13z'
      />
    </svg>
  );
};

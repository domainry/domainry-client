import React from 'react';

export interface Expand1IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Expand1Icon: React.FC<Expand1IconProps> = ({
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
        d='M6.794 8.213a.665.665 0 0 1 .95-.025l3.411 3.338a.665.665 0 0 1 .007.947l-3.335 3.334a.664.664 0 0 1-.94-.002l-.373-.378a.664.664 0 0 1 0-.938l2.499-2.495L6.494 9.48a.665.665 0 0 1-.018-.92z'
      />
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M20.204 2.01A2 2 0 0 1 22 4v16l-.01.204a2 2 0 0 1-1.786 1.785L20 22H4a2 2 0 0 1-1.99-1.796L2 20V4a2 2 0 0 1 2-2h16zM15.75 20.25H20a.25.25 0 0 0 .25-.25V4a.25.25 0 0 0-.25-.25h-4.25zM4 3.75a.25.25 0 0 0-.25.25v16c0 .138.112.25.25.25h10V3.75z'
        clipRule='evenodd'
      />
    </svg>
  );
};

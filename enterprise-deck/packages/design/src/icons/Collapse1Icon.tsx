import React from 'react';

export interface Collapse1IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Collapse1Icon: React.FC<Collapse1IconProps> = ({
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
        d='M9.572 8.188a.65.65 0 0 1 .939.025l.315.346a.67.67 0 0 1-.018.92l-2.49 2.515 2.47 2.495a.67.67 0 0 1 .001.938l-.37.378a.65.65 0 0 1-.929.002l-3.298-3.334a.67.67 0 0 1 .007-.947z'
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

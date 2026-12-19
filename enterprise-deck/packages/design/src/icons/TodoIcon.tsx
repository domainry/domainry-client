import React from 'react';

export interface TodoIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TodoIcon: React.FC<TodoIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M5.3 13.4a3.3 3.3 0 1 1 0 6.6 3.3 3.3 0 0 1 0-6.6m0 1.6a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'

        d='M21.2 16a.8.8 0 0 1 0 1.6h-8.8a.8.8 0 1 1 0-1.6zM8.196 4.274a.801.801 0 0 1 1.207 1.051l-3.26 3.75A1.8 1.8 0 0 1 3.45 9.1L2.207 7.726a.8.8 0 1 1 1.186-1.073l1.244 1.374a.2.2 0 0 0 .299-.003zM21.2 6.4a.8.8 0 0 1 0 1.6h-8.8a.8.8 0 1 1 0-1.6z'
      />
    </svg>
  );
};

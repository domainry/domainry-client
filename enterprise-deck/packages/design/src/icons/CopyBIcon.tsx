import React from 'react';

export interface CopyBIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CopyBIcon: React.FC<CopyBIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M9.5 11.2a.8.8 0 0 1 .8.8v1.7H12a.8.8 0 1 1 0 1.6h-1.7V17a.8.8 0 1 1-1.6 0v-1.7H7a.8.8 0 1 1 0-1.6h1.7V12a.8.8 0 0 1 .8-.8'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M18 2.2A3.8 3.8 0 0 1 21.8 6v7a3.8 3.8 0 0 1-3.8 3.8h-1.2V18a3.8 3.8 0 0 1-3.8 3.8H6A3.8 3.8 0 0 1 2.2 18v-7A3.8 3.8 0 0 1 6 7.2h1.2V6A3.8 3.8 0 0 1 11 2.2zM6 8.8A2.2 2.2 0 0 0 3.8 11v7A2.2 2.2 0 0 0 6 20.2h7a2.2 2.2 0 0 0 2.2-2.2v-7A2.2 2.2 0 0 0 13 8.8zm5-5A2.2 2.2 0 0 0 8.8 6v1.2H13a3.8 3.8 0 0 1 3.8 3.8v4.2H18a2.2 2.2 0 0 0 2.2-2.2V6A2.2 2.2 0 0 0 18 3.8z'
        clipRule='evenodd'
      />
    </svg>
  );
};

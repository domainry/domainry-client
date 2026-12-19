import React from 'react';

export interface DiffLrIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DiffLrIcon: React.FC<DiffLrIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M9.4 11.2a.8.8 0 1 1 0 1.6h-3a.8.8 0 1 1 0-1.6zM16.1 9.7a.8.8 0 0 1 .8.8v.7h.7a.8.8 0 1 1 0 1.6h-.7v.7a.8.8 0 0 1-1.6 0v-.7h-.7a.8.8 0 1 1 0-1.6h.7v-.7a.8.8 0 0 1 .8-.8'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M17.2 3A3.8 3.8 0 0 1 21 6.8v10.4a3.8 3.8 0 0 1-3.8 3.8H6.8A3.8 3.8 0 0 1 3 17.2V6.8A3.8 3.8 0 0 1 6.8 3zM6.8 4.6a2.2 2.2 0 0 0-2.2 2.2v10.4a2.2 2.2 0 0 0 2.2 2.2h4.4V4.6zm6 14.8h4.4a2.2 2.2 0 0 0 2.2-2.2V6.8a2.2 2.2 0 0 0-2.2-2.2h-4.4z'
        clipRule='evenodd'
      />
    </svg>
  );
};

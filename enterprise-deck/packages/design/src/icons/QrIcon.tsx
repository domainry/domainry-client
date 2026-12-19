import React from 'react';

export interface QrIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const QrIcon: React.FC<QrIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M20.2 14.8a.8.8 0 0 1 .8.8v1.6a3.8 3.8 0 0 1-3.8 3.8H6.8A3.8 3.8 0 0 1 3 17.2v-1.6a.8.8 0 0 1 1.6 0v1.6a2.2 2.2 0 0 0 2.2 2.2h10.4a2.2 2.2 0 0 0 2.2-2.2v-1.6a.8.8 0 0 1 .8-.8M16 11.2a.8.8 0 1 1 0 1.6H8a.8.8 0 1 1 0-1.6zM17.2 3A3.8 3.8 0 0 1 21 6.8v1.6a.8.8 0 0 1-1.6 0V6.8a2.2 2.2 0 0 0-2.2-2.2H6.8a2.2 2.2 0 0 0-2.2 2.2v1.6a.8.8 0 1 1-1.6 0V6.8A3.8 3.8 0 0 1 6.8 3z'
      />
    </svg>
  );
};

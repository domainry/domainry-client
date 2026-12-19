import React from 'react';

export interface ShowIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ShowIcon: React.FC<ShowIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M12 7.7a4.3 4.3 0 1 1 0 8.6 4.3 4.3 0 0 1 0-8.6m0 1.6a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M12 4c3.476 0 6.21 1.4 8.07 3.063.929.83 1.649 1.732 2.14 2.575.48.819.79 1.662.79 2.362s-.31 1.543-.79 2.362c-.491.843-1.211 1.746-2.14 2.576A12 12 0 0 1 12 20c-3.476 0-6.21-1.4-8.07-3.062-.929-.83-1.649-1.733-2.14-2.576C1.31 13.543 1 12.7 1 12s.31-1.543.79-2.362C2.28 8.795 3 7.892 3.93 7.063A12 12 0 0 1 12 4m0 1.6c-3.024 0-5.39 1.212-7.005 2.655-.809.723-1.42 1.497-1.825 2.19-.418.715-.57 1.267-.57 1.555s.152.84.57 1.555c.404.692 1.016 1.466 1.825 2.19A10.4 10.4 0 0 0 12 18.398a10.4 10.4 0 0 0 7.004-2.655c.809-.723 1.42-1.497 1.825-2.19.418-.715.57-1.266.57-1.554s-.152-.84-.57-1.556c-.405-.692-1.016-1.466-1.825-2.19A10.4 10.4 0 0 0 12 5.6'
        clipRule='evenodd'
      />
    </svg>
  );
};

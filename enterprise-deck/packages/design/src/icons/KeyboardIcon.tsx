import React from 'react';

export interface KeyboardIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const KeyboardIcon: React.FC<KeyboardIconProps> = ({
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

        d='M18.875 16.475a.4.4 0 0 1-.4.4H5.525a.4.4 0 0 1-.4-.4v-.95c0-.22.18-.4.4-.4h12.95c.22 0 .4.18.4.4zM10.875 12.475a.4.4 0 0 1-.4.4h-2.95a.4.4 0 0 1-.4-.4v-.95c0-.22.18-.4.4-.4h2.95c.22 0 .4.18.4.4zM16.875 12.475a.4.4 0 0 1-.4.4h-2.95a.4.4 0 0 1-.4-.4v-.95c0-.22.18-.4.4-.4h2.95c.22 0 .4.18.4.4zM7.875 8.475a.4.4 0 0 1-.4.4h-1.95a.4.4 0 0 1-.4-.4v-.95c0-.22.18-.4.4-.4h1.95c.22 0 .4.18.4.4zM13.875 8.475a.4.4 0 0 1-.4.4h-2.95a.4.4 0 0 1-.4-.4v-.95c0-.22.18-.4.4-.4h2.95c.22 0 .4.18.4.4zM18.875 8.475a.4.4 0 0 1-.4.4h-1.95a.4.4 0 0 1-.4-.4v-.95c0-.22.18-.4.4-.4h1.95c.22 0 .4.18.4.4z'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M21 3.125c1.035 0 1.875.84 1.875 1.875v14c0 1.035-.84 1.875-1.875 1.875H3A1.875 1.875 0 0 1 1.125 19V5c0-1.036.84-1.875 1.875-1.875zM3 4.875A.125.125 0 0 0 2.875 5v14c0 .069.056.125.125.125h18a.125.125 0 0 0 .125-.125V5A.125.125 0 0 0 21 4.875z'
        clipRule='evenodd'
      />
    </svg>
  );
};

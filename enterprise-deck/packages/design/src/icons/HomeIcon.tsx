import React from 'react';

export interface HomeIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const HomeIcon: React.FC<HomeIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M14 14.775a.801.801 0 0 1 1 1.25 4.8 4.8 0 0 1-6 0 .8.8 0 0 1 1-1.25c1.17.935 2.83.935 4 0'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M10.022 2.77a3.8 3.8 0 0 1 3.957 0l5.199 3.17A3.8 3.8 0 0 1 21 9.186V17.2a3.8 3.8 0 0 1-3.8 3.8H6.8A3.8 3.8 0 0 1 3 17.2V9.185A3.8 3.8 0 0 1 4.821 5.94zm3.124 1.366a2.2 2.2 0 0 0-2.292 0l-5.2 3.17A2.2 2.2 0 0 0 4.6 9.185V17.2a2.2 2.2 0 0 0 2.2 2.2h10.4a2.2 2.2 0 0 0 2.2-2.2V9.185c0-.767-.4-1.48-1.055-1.88z'
        clipRule='evenodd'
      />
    </svg>
  );
};

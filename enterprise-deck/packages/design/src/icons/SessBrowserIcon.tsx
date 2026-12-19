import React from 'react';

export interface SessBrowserIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SessBrowserIcon: React.FC<SessBrowserIconProps> = ({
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

        fillRule='evenodd'
        d='M14.082 13.89c-.045-.77.755-1.33 1.455-.995l.138.079 5.87 3.942c.756.508.53 1.712-.4 1.87l-2.897.49a.1.1 0 0 0-.06.035l-1.866 2.308c-.605.749-1.765.324-1.82-.588zm1.93 5.566.932-1.15c.26-.321.628-.539 1.037-.608l1.484-.252-3.719-2.498z'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'

        d='M18.2 4A3.8 3.8 0 0 1 22 7.8v5a.8.8 0 0 1-1.6 0v-5a2.2 2.2 0 0 0-2.2-2.2H5.8a2.2 2.2 0 0 0-2.2 2.2v8.4a2.2 2.2 0 0 0 2.2 2.2h5a.8.8 0 0 1 0 1.6h-5A3.8 3.8 0 0 1 2 16.2V7.8A3.8 3.8 0 0 1 5.8 4z'
      />
      <path
        fill='currentColor'

        d='M6.6 7.6A1 1 0 1 1 6.6 9.6 1 1 0 0 1 6.6 7.6M10.1 7.6a1.001 1.001 0 1 1-.001 2.002A1.001 1.001 0 0 1 10.1 7.6M13.6 7.6a1.001 1.001 0 1 1-.001 2.002A1.001 1.001 0 0 1 13.6 7.6'
      />
    </svg>
  );
};

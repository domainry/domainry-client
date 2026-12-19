import React from 'react';

export interface ThumbUpFilledIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ThumbUpFilledIcon: React.FC<ThumbUpFilledIconProps> = ({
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
      viewBox='0 0 12 12'
      {...props}
    >
      <path
        d='M1.40279 4.2C1.54086 4.2 1.65279 4.31193 1.65279 4.45L1.65279 10.3C1.65279 10.4381 1.54086 10.55 1.40279 10.55H0.999998C0.861927 10.55 0.749998 10.4381 0.749998 10.3L0.749998 4.45C0.749998 4.31193 0.861927 4.2 0.999998 4.2H1.40279Z'
        fill='currentColor'

      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M6.34886 1.01751C6.58428 0.721952 7.02104 0.662345 7.33176 0.883625L7.9097 1.34164C8.21495 1.58354 8.32356 1.99807 8.17615 2.35858L7.54841 3.89378L10.2825 3.89378C10.9368 3.89406 11.4021 4.50925 11.2039 5.11186C10.9992 5.79998 10.2711 8.24476 9.84393 9.67914C9.65455 10.315 9.07015 10.75 8.40664 10.75L3.55558 10.75C3.0033 10.75 2.55558 10.3023 2.55558 9.75L2.55558 4.82284C2.55558 4.3914 2.83229 4.00861 3.24196 3.8733L3.94765 3.64021C4.22465 3.54873 4.46895 3.37846 4.65066 3.15025L6.34886 1.01751Z'
        clipRule='evenodd'
      />
    </svg>
  );
};

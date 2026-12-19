import React from 'react';

export interface DownloadCircleIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DownloadCircleIcon: React.FC<DownloadCircleIconProps> = ({
  size = 14,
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
      viewBox='0 0 14 14'
      {...props}
    >
      <path
        d='M6.16602 9.63346C6.38731 9.85476 6.7455 9.85476 6.9668 9.63346L9.30013 7.30013C9.52143 7.07883 9.52143 6.72065 9.30013 6.49935C9.07883 6.27805 8.72065 6.27805 8.49935 6.49935L7.30404 7.69401C7.27544 7.72261 7.23203 7.73162 7.19466 7.71615C7.15736 7.70067 7.13285 7.66408 7.13281 7.6237V3.89974C7.13281 3.58678 6.87937 3.33333 6.56641 3.33333C6.25345 3.33333 6 3.58678 6 3.89974V7.6237C5.99996 7.66408 5.97545 7.70067 5.93815 7.71615C5.90078 7.73162 5.85738 7.72261 5.82878 7.69401L4.63346 6.49935C4.41217 6.27805 4.05398 6.27805 3.83268 6.49935C3.61139 6.72065 3.61139 7.07883 3.83268 7.30013L6.16602 9.63346Z'
        fill='currentColor'
      />
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M6.56641 13.1328C10.1931 13.1328 13.1328 10.1931 13.1328 6.56641C13.1328 2.93974 10.1931 0 6.56641 0C2.93974 0 0 2.93974 0 6.56641C0 10.1931 2.93974 13.1328 6.56641 13.1328ZM6.56641 12C3.56566 12 1.13281 9.56715 1.13281 6.56641C1.13281 3.56566 3.56566 1.13281 6.56641 1.13281C9.56715 1.13281 12 3.56566 12 6.56641C12 9.56715 9.56715 12 6.56641 12Z'
        fill='currentColor'
      />
    </svg>
  );
};

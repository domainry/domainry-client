import React from 'react';

export interface VideoIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const VideoIcon: React.FC<VideoIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M10 9.818a.813.813 0 0 1 1.253-.687l3.374 2.182a.82.82 0 0 1 0 1.374l-3.374 2.182A.813.813 0 0 1 10 14.182z'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M12 2c5.523 0 10 4.477 10 10s-4.477 10-10 10S2 17.523 2 12 6.477 2 12 2m0 1.6a8.4 8.4 0 1 0 .001 16.801A8.4 8.4 0 0 0 12 3.6'
        clipRule='evenodd'
      />
    </svg>
  );
};

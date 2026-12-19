import React from 'react';

export interface CloudFailedIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CloudFailedIcon: React.FC<CloudFailedIconProps> = ({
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

        d='M14.491 14.935a.8.8 0 1 1 1.131 1.13l-2.263 2.263 2.263 2.263a.8.8 0 0 1-1.13 1.132l-2.265-2.264-2.261 2.264a.8.8 0 0 1-1.132-1.132l2.263-2.263-2.263-2.263a.8.8 0 1 1 1.132-1.13l2.262 2.261z'
      />
      <path
        fill='currentColor'

        d='M9.6 2.8a8.2 8.2 0 0 1 7.55 5.006 5.7 5.7 0 0 1 5.45 5.693l-.01.331a5.7 5.7 0 0 1-2.083 4.083.8.8 0 0 1-1.014-1.238A4.1 4.1 0 0 0 16.9 9.4h-.87l-.186-.54A6.6 6.6 0 0 0 9.87 4.404L9.6 4.4A6.6 6.6 0 0 0 6.13 16.614a.8.8 0 1 1-.843 1.36 8.2 8.2 0 0 1-3.882-6.7L1.4 11a8.2 8.2 0 0 1 8.2-8.2'
      />
    </svg>
  );
};

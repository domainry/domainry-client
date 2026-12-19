import React from 'react';

export interface CloudFullIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CloudFullIcon: React.FC<CloudFullIconProps> = ({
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
      <g clipPath='url(#cloud-full-clip0_9457_1958)'>
        <path
          fill='currentColor'

          d='M5.482 3.638A8.43 8.43 0 0 1 11 3.32v.009a8.55 8.55 0 0 1 6.078 9.67h.962a9.6 9.6 0 0 0-.321-4.285h.332a5.86 5.86 0 0 1 4.22 1.813 6.25 6.25 0 0 1 1.73 4.33 6.25 6.25 0 0 1-1.73 4.33A5.86 5.86 0 0 1 18.05 21H8.698a8.5 8.5 0 0 1-4.582-1.35A8.9 8.9 0 0 1 .917 16.02a9.27 9.27 0 0 1-.884-4.807 9.2 9.2 0 0 1 1.682-4.58 8.74 8.74 0 0 1 3.767-2.996'
        />
      </g>
      <defs>
        <clipPath id='cloud-full-clip0_9457_1958'>
          <path fill='currentColor' d='M0 0h24v24H0z' />
        </clipPath>
      </defs>
    </svg>
  );
};

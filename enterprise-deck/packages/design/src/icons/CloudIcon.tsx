import React from 'react';

export interface CloudIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CloudIcon: React.FC<CloudIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M1.40039 11.7998C1.40052 7.27108 5.07204 3.60059 9.60059 3.60059C12.9972 3.60076 15.9056 5.6663 17.1504 8.60645C20.1817 8.73778 22.5995 11.2359 22.5996 14.2998L22.5928 14.5928C22.4403 17.6047 19.9492 20 16.8994 20H16.8984L9.21875 19.9902H9.19922L9.17969 19.9893C4.9817 19.7766 1.61649 16.4081 1.41016 12.209L1.40039 11.7998ZM3 11.7998C3 15.3264 5.76656 18.2075 9.24707 18.3906L16.8994 18.3994C19.1638 18.3994 21 16.5642 21 14.2998C20.9999 12.0357 19.1639 10.2002 16.8994 10.2002H16.0283L15.8428 9.66016C14.9809 7.14566 12.6463 5.3178 9.87012 5.20605L9.60059 5.2002C5.95547 5.2002 3.00012 8.15493 3 11.7998Z'
        fill='currentColor'

      />
    </svg>
  );
};

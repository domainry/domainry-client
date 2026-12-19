import React from 'react';

export interface ReviseIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ReviseIcon: React.FC<ReviseIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M20.2 9.5c0-.306-.026-.605-.073-.897l-2.161 2.163a3.347 3.347 0 0 1-4.732-4.732l2.16-2.163a5.7 5.7 0 0 0-6.183 7.759l.075.183a.5.5 0 0 1-.11.541l-4.81 4.811a1.746 1.746 0 1 0 2.468 2.47l4.67-4.672.14-.14a.5.5 0 0 1 .541-.111l.184.074A5.7 5.7 0 0 0 20.2 9.5Zm1.6 0a7.3 7.3 0 0 1-9.523 6.951l-4.311 4.315a3.346 3.346 0 0 1-4.731-4.732l4.312-4.314a7.3 7.3 0 0 1 9.68-8.991.8.8 0 0 1 .267 1.307l-3.129 3.129a1.747 1.747 0 0 0 2.47 2.47l3.127-3.13a.8.8 0 0 1 1.308.266c.34.843.53 1.764.53 2.729Z'
      />
    </svg>
  );
};

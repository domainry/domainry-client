import React from 'react';

export interface NotifyIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const NotifyIcon: React.FC<NotifyIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M10.625 15.55v-.675h-2.75v1.584c0 .906.173 1.805.51 2.646l1.024 2.56a.125.125 0 0 0 .172.066l2.223-1.111a.126.126 0 0 0 .06-.156l-.674-1.798a8.9 8.9 0 0 1-.565-3.116m9.5-11.827a.126.126 0 0 0-.187-.109l-4.12 2.355a6.9 6.9 0 0 1-3.412.906H7.875v6.25h4.531c1.197 0 2.373.313 3.411.906l4.12 2.355a.126.126 0 0 0 .188-.11zM3.875 13c0 .069.056.125.125.125h2.125v-6.25H4A.125.125 0 0 0 3.875 7zm18 3.276c0 1.44-1.556 2.342-2.806 1.628l-4.12-2.354a5.1 5.1 0 0 0-2.543-.675h-.031v.675c0 .854.154 1.7.454 2.5l.674 1.8a1.876 1.876 0 0 1-.917 2.335l-2.223 1.112a1.875 1.875 0 0 1-2.579-.982l-1.024-2.56a8.9 8.9 0 0 1-.635-3.296v-1.584H4A1.875 1.875 0 0 1 2.125 13V7c0-1.036.84-1.875 1.875-1.875h8.406c.892 0 1.769-.233 2.543-.675l4.12-2.354c1.25-.715 2.806.188 2.806 1.627z'
      />
    </svg>
  );
};

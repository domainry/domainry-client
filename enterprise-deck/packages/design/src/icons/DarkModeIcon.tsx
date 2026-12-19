import React from 'react';

export interface DarkModeIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DarkModeIcon: React.FC<DarkModeIconProps> = ({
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

        d='M10.4 6.5c0-.892.128-1.755.363-2.572A8.2 8.2 0 0 0 12.2 20.2a8.195 8.195 0 0 0 7.267-4.406C14.44 15.671 10.4 11.559 10.4 6.5Zm1.6 0a7.7 7.7 0 0 0 8.613 7.644.8.8 0 0 1 .85 1.055c-1.327 3.84-4.97 6.6-9.263 6.6-5.413 0-9.8-4.387-9.8-9.799 0-5.322 4.242-9.65 9.53-9.794a.8.8 0 0 1 .75 1.129A7.668 7.668 0 0 0 12 6.5Z'
      />
    </svg>
  );
};

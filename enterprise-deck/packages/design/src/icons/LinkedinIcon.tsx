import React from 'react';

export interface LinkedinIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const LinkedinIcon: React.FC<LinkedinIconProps> = ({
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

        d='M17.632 17.61h-2.37v-3.707c0-.884-.018-2.022-1.235-2.022-1.235 0-1.424.962-1.424 1.957v3.772h-2.369V9.986h2.276v1.039h.03c.318-.6 1.092-1.23 2.247-1.23 2.401 0 2.845 1.576 2.845 3.63zM7.558 8.943a1.373 1.373 0 1 1 0-2.749A1.377 1.377 0 0 1 8.934 7.57a1.373 1.373 0 0 1-1.376 1.374m1.187 8.668H6.369V9.986h2.376zM18.817 3.994H5.18C4.528 3.994 4 4.51 4 5.144v13.678c0 .635.528 1.15 1.18 1.15h13.634c.652 0 1.186-.514 1.186-1.15V5.145c0-.635-.534-1.15-1.186-1.15z'
      />
    </svg>
  );
};

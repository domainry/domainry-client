import React from 'react';

export interface RefreshIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const RefreshIcon: React.FC<RefreshIconProps> = ({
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

        d='M2.5 12a9.5 9.5 0 0 1 16.91-5.944l.314-1.762a.8.8 0 0 1 1.575.281l-.675 3.783a.8.8 0 0 1-.887.653l-3.77-.473a.8.8 0 0 1 .199-1.588l2.12.266A7.9 7.9 0 1 0 19.9 12a.8.8 0 0 1 1.601 0 9.5 9.5 0 0 1-19 0'
      />
    </svg>
  );
};

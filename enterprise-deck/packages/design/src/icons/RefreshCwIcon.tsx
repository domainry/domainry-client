import React from 'react';

export interface RefreshCwIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const RefreshCwIcon: React.FC<RefreshCwIconProps> = ({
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

        d='M20.7 11.2a.8.8 0 0 1 .8.8c0 5.247-4.254 9.5-9.5 9.5a9.48 9.48 0 0 1-7.41-3.556l-.314 1.762a.8.8 0 0 1-1.575-.281l.675-3.782a.8.8 0 0 1 .887-.654l3.77.473a.8.8 0 0 1-.199 1.588l-2.12-.266A7.901 7.901 0 0 0 19.9 12a.8.8 0 0 1 .8-.8M12 2.5a9.48 9.48 0 0 1 7.41 3.556l.314-1.762a.8.8 0 0 1 1.575.281l-.675 3.782a.8.8 0 0 1-.887.654l-3.77-.473a.8.8 0 0 1 .199-1.588l2.12.266A7.9 7.9 0 0 0 4.1 12a.8.8 0 0 1-1.6 0A9.5 9.5 0 0 1 12 2.5'
      />
    </svg>
  );
};

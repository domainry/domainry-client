import React from 'react';

export interface ArrowDownBIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ArrowDownBIcon: React.FC<ArrowDownBIconProps> = ({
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
        d='M13 15.5h2.444a.5.5 0 0 1 .408.79l-3.145 4.417a1 1 0 0 1-1.414 0L8.148 16.29a.5.5 0 0 1 .408-.79H11v-12a.5.5 0 0 1 .5-.5h1a.5.5 0 0 1 .5.5z'
      />
    </svg>
  );
};

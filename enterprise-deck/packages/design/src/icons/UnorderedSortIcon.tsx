import React from 'react';

export interface UnorderedSortIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const UnorderedSortIcon: React.FC<UnorderedSortIconProps> = ({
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

        d='M4.6 16.4a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2M20.3 17.2a.8.8 0 0 1 0 1.6h-9.7a.8.8 0 1 1 0-1.6zM4.6 10.4a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2M20.3 11.2a.8.8 0 0 1 0 1.6h-9.7a.8.8 0 1 1 0-1.6zM4.6 4.4a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2M20.3 5.2a.8.8 0 0 1 0 1.6h-9.7a.8.8 0 1 1 0-1.6z'
      />
    </svg>
  );
};

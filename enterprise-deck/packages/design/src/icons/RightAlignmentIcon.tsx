import React from 'react';

export interface RightAlignmentIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const RightAlignmentIcon: React.FC<RightAlignmentIconProps> = ({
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

        d='M7.8 18.2a.8.8 0 0 0 0 1.6h12.4a.8.8 0 0 0 0-1.6zM13 11.2a.8.8 0 0 0 0 1.6h7.2a.8.8 0 0 0 0-1.6zM3.8 4.2a.8.8 0 0 0 0 1.6h16.4a.8.8 0 0 0 0-1.6z'
      />
    </svg>
  );
};

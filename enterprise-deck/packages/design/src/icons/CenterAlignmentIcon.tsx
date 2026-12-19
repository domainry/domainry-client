import React from 'react';

export interface CenterAlignmentIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CenterAlignmentIcon: React.FC<CenterAlignmentIconProps> = ({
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

        d='M18.2 18.2a.8.8 0 0 1 0 1.6H5.8a.8.8 0 0 1 0-1.6zM15.6 11.2a.8.8 0 0 1 0 1.6H8.4a.8.8 0 1 1 0-1.6zM20.2 4.2a.8.8 0 0 1 0 1.6H3.8a.8.8 0 0 1 0-1.6z'
      />
    </svg>
  );
};

import React from 'react';

export interface HooksIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const HooksIcon: React.FC<HooksIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M20.2 18.2a.8.8 0 0 1 0 1.6H3.8a.8.8 0 0 1 0-1.6h16.4ZM3.234 8.435a.8.8 0 0 1 1.131 0l3 3a.8.8 0 0 1 0 1.13l-3 3a.8.8 0 1 1-1.13-1.13L5.668 12 3.234 9.565a.8.8 0 0 1 0-1.13ZM20.2 11.2a.8.8 0 0 1 0 1.6H12a.8.8 0 1 1 0-1.6h8.2Zm0-7a.8.8 0 0 1 0 1.6H3.8a.8.8 0 0 1 0-1.6h16.4Z'
      />
    </svg>
  );
};

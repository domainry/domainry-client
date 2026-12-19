import React from 'react';

export interface BackIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const BackIcon: React.FC<BackIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M10.4345 19.5653C10.7469 19.8778 11.2529 19.8778 11.5653 19.5653C11.8778 19.2529 11.8778 18.7469 11.5653 18.4345L5.93057 12.7997H19.9999C20.4417 12.7997 20.7997 12.4417 20.7997 11.9999C20.7997 11.5581 20.4417 11.2001 19.9999 11.2001H5.93057L11.5653 5.56534C11.8778 5.25292 11.8778 4.7469 11.5653 4.43448C11.2529 4.12212 10.7469 4.12208 10.4345 4.43448L3.43448 11.4345C3.12208 11.7469 3.12212 12.2529 3.43448 12.5653L10.4345 19.5653Z'
        fill='currentColor'

      />
    </svg>
  );
};

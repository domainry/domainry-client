import React from 'react';

export interface MaximizeIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const MaximizeIcon: React.FC<MaximizeIconProps> = ({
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
        fillRule='evenodd'
        clipRule='evenodd'
        d='M21.1025 2.00488C21.6067 2.05621 22 2.48232 22 3V21L21.9951 21.1025C21.9472 21.573 21.573 21.9472 21.1025 21.9951L21 22H3C2.48232 22 2.05621 21.6067 2.00488 21.1025L2 21V3C2 2.44772 2.44772 2 3 2H21L21.1025 2.00488ZM3.75 20.25H20.25V3.75H3.75V20.25Z'
      />
    </svg>
  );
};

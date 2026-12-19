import React from 'react';

export interface CapabilitiesIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CapabilitiesIcon: React.FC<CapabilitiesIconProps> = ({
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
        d='M7.2 12.6a4.2 4.2 0 1 1 0 8.4 4.2 4.2 0 0 1 .001-8.4Zm0 1.6a2.601 2.601 0 0 0 0 5.2 2.6 2.6 0 0 0 0-5.2Zm9.6-1.6a4.2 4.2 0 1 1-.001 8.401 4.2 4.2 0 0 1 .002-8.4Zm0 1.6a2.6 2.6 0 1 0 .001 5.202 2.6 2.6 0 0 0 0-5.202ZM7.2 3a4.2 4.2 0 1 1-.001 8.4A4.2 4.2 0 0 1 7.2 3Zm0 1.6a2.6 2.6 0 1 0 0 5.199 2.6 2.6 0 0 0 0-5.2ZM16.8 3a4.2 4.2 0 1 1-.002 8.4 4.2 4.2 0 0 1 .003-8.4Zm0 1.6a2.601 2.601 0 0 0 0 5.2 2.6 2.6 0 0 0 0-5.2Z'
        clipRule='evenodd'
      />
    </svg>
  );
};

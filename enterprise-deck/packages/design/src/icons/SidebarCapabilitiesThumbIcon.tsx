import React from 'react';

export interface SidebarCapabilitiesThumbIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SidebarCapabilitiesThumbIcon: React.FC<SidebarCapabilitiesThumbIconProps> = ({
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
        d='M6.75 13.15a4.1 4.1 0 1 1 0 8.199 4.1 4.1 0 0 1 0-8.199m0 1.7a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8M17.25 13.15a4.1 4.1 0 1 1 0 8.199 4.1 4.1 0 0 1 0-8.199m0 1.7a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8M6.75 2.65a4.1 4.1 0 1 1 0 8.199 4.1 4.1 0 0 1 0-8.199m0 1.7a2.4 2.4 0 1 0 0 4.801 2.4 2.4 0 0 0 0-4.801M17.25 2.65a4.1 4.1 0 1 1 0 8.199 4.1 4.1 0 0 1 0-8.199m0 1.7a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8'
        clipRule='evenodd'
      />
    </svg>
  );
};

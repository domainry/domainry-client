import React from 'react';

export interface SidebarCapabilitiesIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SidebarCapabilitiesIcon: React.FC<SidebarCapabilitiesIconProps> = ({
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
      viewBox='0 0 16 16'
      {...props}
    >
      <path
        fill='currentColor'
        d='M4.5 3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3M1.667 4.5a2.833 2.833 0 1 1 5.666 0 2.833 2.833 0 0 1-5.666 0M11.5 3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3M8.667 4.5a2.833 2.833 0 1 1 5.666 0 2.833 2.833 0 0 1-5.666 0M4.5 10a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3m-2.833 1.5a2.833 2.833 0 1 1 5.666 0 2.833 2.833 0 0 1-5.666 0M11.5 10a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3m-2.833 1.5a2.833 2.833 0 1 1 5.666 0 2.833 2.833 0 0 1-5.666 0'
      />
    </svg>
  );
};

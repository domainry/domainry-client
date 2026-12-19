import React from 'react';

export interface ToolIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ToolIcon: React.FC<ToolIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='m22.5 7-.01.204A2 2 0 0 1 21 8.934V20a2 2 0 0 1-1.796 1.99L19 22H5a2 2 0 0 1-2-2V8.934A2 2 0 0 1 1.5 7V4a2 2 0 0 1 2-2h17l.204.01a2 2 0 0 1 1.785 1.786L22.5 4zm-3.25 2H4.75v11c0 .138.112.25.25.25h14a.25.25 0 0 0 .25-.25zm1.5-5a.25.25 0 0 0-.25-.25h-17a.25.25 0 0 0-.25.25v3c0 .138.112.25.25.25h17a.25.25 0 0 0 .25-.25z'
        clipRule='evenodd'
      />
    </svg>
  );
};

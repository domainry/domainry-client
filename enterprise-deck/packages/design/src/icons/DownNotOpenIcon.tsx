import React from 'react';

export interface DownNotOpenIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DownNotOpenIcon: React.FC<DownNotOpenIconProps> = ({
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
        d='m22 20-.01.204a2 2 0 0 1-1.786 1.785L20 22H4a2 2 0 0 1-1.99-1.796L2 20V4a2 2 0 0 1 2-2h16l.204.01A2 2 0 0 1 22 4zm-1.75-3.25H3.75V20c0 .138.112.25.25.25h16a.25.25 0 0 0 .25-.25zm0-12.75a.25.25 0 0 0-.25-.25H4a.25.25 0 0 0-.25.25v11h16.5z'
        clipRule='evenodd'
      />
    </svg>
  );
};

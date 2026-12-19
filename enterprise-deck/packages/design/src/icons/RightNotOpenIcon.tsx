import React from 'react';

export interface RightNotOpenIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const RightNotOpenIcon: React.FC<RightNotOpenIconProps> = ({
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
        d='M20.204 2.01A2 2 0 0 1 22 4v16l-.01.204a2 2 0 0 1-1.786 1.785L20 22H4a2 2 0 0 1-1.99-1.796L2 20V4a2 2 0 0 1 2-2h16zM4 3.75a.25.25 0 0 0-.25.25v16c0 .138.112.25.25.25h11V3.75zm12.75 16.5H20a.25.25 0 0 0 .25-.25V4a.25.25 0 0 0-.25-.25h-3.25z'
        clipRule='evenodd'
      />
    </svg>
  );
};

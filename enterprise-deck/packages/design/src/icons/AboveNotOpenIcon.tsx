import React from 'react';

export interface AboveNotOpenIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const AboveNotOpenIcon: React.FC<AboveNotOpenIconProps> = ({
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
        d='M22 20a2 2 0 0 1-1.796 1.99L20 22H4a2 2 0 0 1-2-2V4l.01-.204A2 2 0 0 1 4 2h16l.204.01a2 2 0 0 1 1.785 1.786L22 4zM20.25 9H3.75v11c0 .138.112.25.25.25h16a.25.25 0 0 0 .25-.25zm0-5a.25.25 0 0 0-.25-.25H4a.25.25 0 0 0-.25.25v3.25h16.5z'
        clipRule='evenodd'
      />
    </svg>
  );
};

import React from 'react';

export interface LeftNotOpenIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const LeftNotOpenIcon: React.FC<LeftNotOpenIconProps> = ({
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
        d='M20 2a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM4 3.75a.25.25 0 0 0-.25.25v16c0 .138.112.25.25.25h3.25V3.75zm5 16.5h11a.25.25 0 0 0 .25-.25V4a.25.25 0 0 0-.25-.25H9z'
        clipRule='evenodd'
      />
    </svg>
  );
};

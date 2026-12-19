import React from 'react';

export interface DifflensIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DifflensIcon: React.FC<DifflensIconProps> = ({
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
        d='M14.375 13.85a.5.5 0 0 1 .5.5v.75a.5.5 0 0 1-.5.5h-4.75a.5.5 0 0 1-.5-.5v-.75a.5.5 0 0 1 .5-.5zM12.375 6.5a.5.5 0 0 1 .5.5v1.5h1.5a.5.5 0 0 1 .5.5v.75a.5.5 0 0 1-.5.5h-1.5v1.5a.5.5 0 0 1-.5.5h-.75a.5.5 0 0 1-.5-.5v-1.5h-1.5a.5.5 0 0 1-.5-.5V9a.5.5 0 0 1 .5-.5h1.5V7a.5.5 0 0 1 .5-.5z'
      />
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M20.5 2.625A2.375 2.375 0 0 1 22.875 5v12.5a2.375 2.375 0 0 1-2.375 2.375H7.483L2.91 22.488a.5.5 0 0 1-.378.05l-1.036-.278a.5.5 0 0 1-.37-.483V5A2.375 2.375 0 0 1 3.5 2.625zm-17 1.75A.625.625 0 0 0 2.875 5l.005 13.125H20.5c.345 0 .625-.28.625-.625V5a.625.625 0 0 0-.625-.625z'
        clipRule='evenodd'
      />
    </svg>
  );
};

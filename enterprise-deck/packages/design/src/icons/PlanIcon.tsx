import React from 'react';

export interface PlanIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const PlanIcon: React.FC<PlanIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M15.5 15.85a.5.5 0 0 1 .5.5V17a.5.5 0 0 1-.5.5h-7A.5.5 0 0 1 8 17v-.65a.5.5 0 0 1 .5-.5zM15.5 11.35a.5.5 0 0 1 .5.5v.65a.5.5 0 0 1-.5.5h-7a.5.5 0 0 1-.5-.5v-.65a.5.5 0 0 1 .5-.5z'
      />
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M15.5 1a1 1 0 0 1 1 1v1H19a2 2 0 0 1 2 2v16l-.01.204a2 2 0 0 1-1.786 1.785L19 23H5l-.204-.01a2 2 0 0 1-1.785-1.786L3 21V5a2 2 0 0 1 2-2h2.5V2a1 1 0 0 1 1-1zM5 4.75a.25.25 0 0 0-.25.25v16c0 .138.112.25.25.25h14a.25.25 0 0 0 .25-.25V5a.25.25 0 0 0-.25-.25h-2.5v1l-.005.103a1 1 0 0 1-.893.892l-.102.005h-7l-.103-.005a1 1 0 0 1-.892-.892L7.5 5.75v-1zM9.25 5h5.5V2.75h-5.5z'
        clipRule='evenodd'
      />
    </svg>
  );
};

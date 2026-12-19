import React from 'react';

export interface UploadIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const UploadIcon: React.FC<UploadIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M20.2 15.2a.8.8 0 0 1 .8.8v1.2a3.8 3.8 0 0 1-3.8 3.8H6.8A3.8 3.8 0 0 1 3 17.2V16a.8.8 0 0 1 1.6 0v1.2a2.2 2.2 0 0 0 2.2 2.2h10.4a2.2 2.2 0 0 0 2.2-2.2V16a.8.8 0 0 1 .8-.8'
      />
      <path
        fill='currentColor'

        d='M11.435 3.235a.8.8 0 0 1 1.13 0l5 5a.8.8 0 1 1-1.13 1.13L12.8 5.731V15a.8.8 0 0 1-1.6 0V5.73L7.565 9.365a.8.8 0 1 1-1.13-1.13z'
      />
    </svg>
  );
};

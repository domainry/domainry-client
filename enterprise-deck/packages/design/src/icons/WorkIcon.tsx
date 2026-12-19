import React from 'react';

export interface WorkIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const WorkIcon: React.FC<WorkIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M14 2.7A3.3 3.3 0 0 1 17.3 6v.2h.9A3.8 3.8 0 0 1 22 10v7.2a3.8 3.8 0 0 1-3.8 3.8H5.8A3.8 3.8 0 0 1 2 17.2V10a3.8 3.8 0 0 1 3.8-3.8h.9V6A3.3 3.3 0 0 1 10 2.7zM3.6 17.2a2.2 2.2 0 0 0 2.2 2.2h12.4a2.2 2.2 0 0 0 2.2-2.2V13H3.6zm2.2-9.4A2.2 2.2 0 0 0 3.6 10v1.4h16.8V10a2.2 2.2 0 0 0-2.2-2.2zM10 4.3A1.7 1.7 0 0 0 8.3 6v.2h7.4V6A1.7 1.7 0 0 0 14 4.3z'
        clipRule='evenodd'
      />
    </svg>
  );
};

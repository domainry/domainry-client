import React from 'react';

export interface TabletIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TabletIcon: React.FC<TabletIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M12 15.75a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M5.75 2.25a2 2 0 0 0-1.99 1.796l-.01.204v16a2 2 0 0 0 2 2h12.5a2 2 0 0 0 2-2v-16l-.01-.204a2 2 0 0 0-1.99-1.796zM18.25 4a.25.25 0 0 1 .25.25v16a.25.25 0 0 1-.25.25H5.75a.25.25 0 0 1-.25-.25v-16A.25.25 0 0 1 5.75 4z'
        clipRule='evenodd'
      />
    </svg>
  );
};

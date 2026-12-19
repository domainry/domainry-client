import React from 'react';

export interface ProIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ProIcon: React.FC<ProIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M10 6.5a.35.35 0 0 1 .344.286l.367 1.944a.7.7 0 0 0 .558.558l1.945.368a.35.35 0 0 1 0 .688l-1.945.368a.7.7 0 0 0-.558.558l-.367 1.944a.351.351 0 0 1-.688 0l-.367-1.944a.7.7 0 0 0-.559-.558l-1.944-.368a.35.35 0 0 1 0-.688l1.944-.368a.7.7 0 0 0 .559-.558l.367-1.944A.35.35 0 0 1 10 6.5'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M16.162 3c.75 0 1.47.301 1.996.836l4.14 4.207a2.8 2.8 0 0 1 .01 3.918l-8.303 8.525a2.8 2.8 0 0 1-4.011 0L1.692 11.96a2.8 2.8 0 0 1 .01-3.917l4.14-4.207A2.8 2.8 0 0 1 7.836 3zM7.837 4.6c-.321 0-.63.129-.855.358L2.843 9.165a1.2 1.2 0 0 0-.005 1.679l8.302 8.526a1.2 1.2 0 0 0 1.72 0l8.3-8.525a1.2 1.2 0 0 0-.003-1.68l-4.14-4.207a1.2 1.2 0 0 0-.855-.358z'
        clipRule='evenodd'
      />
    </svg>
  );
};

import React from 'react';

export interface ExitIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ExitIcon: React.FC<ExitIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M11 3a.8.8 0 0 1 0 1.6H6.8a2.2 2.2 0 0 0-2.2 2.2v10.4a2.2 2.2 0 0 0 2.2 2.2H11a.8.8 0 1 1 0 1.6H6.8A3.8 3.8 0 0 1 3 17.2V6.8A3.8 3.8 0 0 1 6.8 3z'
      />
      <path
        fill='currentColor'

        d='M14.635 6.435a.8.8 0 0 1 1.13 0l5 5a.8.8 0 0 1 0 1.13l-5 5a.8.8 0 1 1-1.13-1.13L18.27 12.8H9a.8.8 0 1 1 0-1.6h9.27l-3.635-3.635a.8.8 0 0 1 0-1.13'
      />
    </svg>
  );
};

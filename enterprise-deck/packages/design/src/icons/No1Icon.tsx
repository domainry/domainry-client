import React from 'react';

export interface No1IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const No1Icon: React.FC<No1IconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M11.722 7.45a.8.8 0 0 1 1.078.75v7.6a.8.8 0 1 1-1.6 0V9.35l-.922.341a.8.8 0 0 1-.556-1.5z'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M12 2c5.523 0 10 4.477 10 10s-4.477 10-10 10S2 17.523 2 12 6.477 2 12 2m0 1.6a8.4 8.4 0 1 0 .001 16.801A8.4 8.4 0 0 0 12 3.6'
        clipRule='evenodd'
      />
    </svg>
  );
};

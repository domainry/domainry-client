import React from 'react';

export interface No11IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const No11Icon: React.FC<No11IconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M9.77 8.313a2.802 2.802 0 0 1 4.277 3.624L11.72 14.7h2.68a.8.8 0 0 1 0 1.6H10a.801.801 0 0 1-.612-1.315l3.435-4.08a1.203 1.203 0 0 0-1.835-1.553l-.379.445A.8.8 0 0 1 9.391 8.76z'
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

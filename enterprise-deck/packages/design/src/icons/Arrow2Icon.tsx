import React from 'react';

export interface Arrow2IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Arrow2Icon: React.FC<Arrow2IconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M16.723 16H7.277a1.25 1.25 0 0 1-1.054-1.921l4.722-7.422a1.25 1.25 0 0 1 2.11 0l4.723 7.422A1.25 1.25 0 0 1 16.723 16'
      />
    </svg>
  );
};

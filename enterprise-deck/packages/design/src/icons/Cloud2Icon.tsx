import React from 'react';

export interface Cloud2IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Cloud2Icon: React.FC<Cloud2IconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M11.935 13.635a.8.8 0 0 1 1.13 0l3 3a.8.8 0 1 1-1.13 1.13L13.3 16.132v5.07a.8.8 0 0 1-1.6 0v-5.07l-1.635 1.635a.8.8 0 1 1-1.13-1.131z'
      />
      <path
        fill='currentColor'
        d='M9.6 2.8a8.2 8.2 0 0 1 7.55 5.006 5.7 5.7 0 0 1 5.45 5.693l-.01.331a5.7 5.7 0 0 1-2.083 4.083.8.8 0 0 1-1.014-1.238A4.1 4.1 0 0 0 16.9 9.4h-.87l-.186-.54A6.6 6.6 0 0 0 9.87 4.404L9.6 4.4A6.6 6.6 0 0 0 6.13 16.614a.8.8 0 1 1-.843 1.36 8.2 8.2 0 0 1-3.882-6.7L1.4 11a8.2 8.2 0 0 1 8.2-8.2'
      />
    </svg>
  );
};

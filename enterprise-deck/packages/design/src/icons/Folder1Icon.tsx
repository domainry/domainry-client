import React from 'react';

export interface Folder1IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Folder1Icon: React.FC<Folder1IconProps> = ({
  size = 24,
  className = '',
  ...props
}) => {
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
        d='M12 9.7a3.3 3.3 0 0 1 3.202 2.5H17a.8.8 0 1 1 0 1.6h-1.798a3.3 3.3 0 0 1-6.404 0H7a.8.8 0 1 1 0-1.6h1.798A3.3 3.3 0 0 1 12 9.7m0 1.6a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M8.92 3c1.11 0 2.166.488 2.888 1.33.418.487 1.031.77 1.672.77h4.721c2.098 0 3.8 1.701 3.8 3.8v7.9a3.8 3.8 0 0 1-3.8 3.8h-12.4A3.8 3.8 0 0 1 2 16.8v-10A3.8 3.8 0 0 1 5.8 3zM5.8 4.6a2.2 2.2 0 0 0-2.2 2.2v10A2.2 2.2 0 0 0 5.8 19h12.401a2.2 2.2 0 0 0 2.2-2.2V8.9a2.2 2.2 0 0 0-2.2-2.2h-4.72a3.8 3.8 0 0 1-2.887-1.33A2.2 2.2 0 0 0 8.92 4.6z'
        clipRule='evenodd'
      />
    </svg>
  );
};

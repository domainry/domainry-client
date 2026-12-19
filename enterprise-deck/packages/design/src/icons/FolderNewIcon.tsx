import React from 'react';

export interface FolderNewIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const FolderNewIcon: React.FC<FolderNewIconProps> = ({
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
        d='M8.92 3c1.11 0 2.166.488 2.888 1.33.418.487 1.031.77 1.672.77h4.721c2.098 0 3.8 1.701 3.8 3.8v1.53a2.8 2.8 0 0 1 1.24 2.977l-.938 4.217a3.8 3.8 0 0 1-3.71 2.976H5.802A3.8 3.8 0 0 1 2 16.8v-10A3.8 3.8 0 0 1 5.8 3zM5.8 4.6a2.2 2.2 0 0 0-2.2 2.2v10A2.2 2.2 0 0 0 5.8 19h12.794a2.2 2.2 0 0 0 2.147-1.723l.937-4.217a1.2 1.2 0 0 0-1.171-1.46h-11.9a2.2 2.2 0 0 0-2.148 1.722l-.478 2.152a.8.8 0 0 1-1.562-.348l.478-2.15A3.8 3.8 0 0 1 8.607 10H20.4V8.9a2.2 2.2 0 0 0-2.199-2.2h-4.72a3.8 3.8 0 0 1-2.887-1.33A2.2 2.2 0 0 0 8.92 4.6z'
        clipRule='evenodd'
      />
    </svg>
  );
};

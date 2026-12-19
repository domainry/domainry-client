import React from 'react';

export interface DownloadAppIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DownloadAppIcon: React.FC<DownloadAppIconProps> = ({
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

        d='M19.94 7.28a.8.8 0 0 1 1.067.372c1.797 3.723 1.154 8.33-1.936 11.42-3.905 3.904-10.237 3.904-14.143 0a10.006 10.006 0 0 1-1.937-11.42.8.8 0 0 1 1.441.696 8.404 8.404 0 0 0 1.628 9.591 8.4 8.4 0 0 0 11.88 0 8.404 8.404 0 0 0 1.627-9.591.8.8 0 0 1 .372-1.069Z'
      />
      <path
        fill='currentColor'

        d='M12 2a.8.8 0 0 1 .8.8v9.27l2.634-2.635a.8.8 0 1 1 1.131 1.13l-4 4a.8.8 0 0 1-1.07.055l-.06-.055-4-4a.8.8 0 0 1 1.13-1.13l2.635 2.634V2.8A.8.8 0 0 1 12 2Z'
      />
    </svg>
  );
};

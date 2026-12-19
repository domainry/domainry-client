import React from 'react';

export interface CloudAddIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CloudAddIcon: React.FC<CloudAddIconProps> = ({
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

        d='M12.5 13.4a.8.8 0 0 1 .8.8v2.7H16a.8.8 0 1 1 0 1.6h-2.7v2.7a.8.8 0 0 1-1.6 0v-2.7H9a.8.8 0 0 1 0-1.6h2.7v-2.7a.8.8 0 0 1 .8-.8Z'
      />
      <path
        fill='currentColor'

        d='M9.6 2.8a8.197 8.197 0 0 1 7.55 5.006 5.7 5.7 0 0 1 5.45 5.693l-.01.331a5.692 5.692 0 0 1-2.083 4.083.8.8 0 0 1-1.014-1.238A4.1 4.1 0 0 0 16.9 9.4h-.87l-.186-.54A6.602 6.602 0 0 0 9.87 4.404L9.6 4.4a6.6 6.6 0 0 0-3.47 12.214.8.8 0 1 1-.843 1.36 8.197 8.197 0 0 1-3.882-6.7L1.4 11a8.2 8.2 0 0 1 8.2-8.2Z'
      />
    </svg>
  );
};

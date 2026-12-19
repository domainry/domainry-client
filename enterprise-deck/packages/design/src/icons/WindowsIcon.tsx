import React from 'react';

export interface WindowsIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const WindowsIcon: React.FC<WindowsIconProps> = ({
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
      viewBox='0 0 14 14'
      {...props}
    >
      <path
        fill='currentColor'

        d='m1.75 3.196 4.304-.593v4.158H1.75zm0 7.608 4.304.593V7.29H1.75zm4.777.656 5.724.79V7.29H6.527zm0-8.92V6.76h5.724V1.75z'
      />
    </svg>
  );
};

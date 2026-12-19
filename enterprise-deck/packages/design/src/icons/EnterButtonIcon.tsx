import React from 'react';

export interface EnterButtonIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const EnterButtonIcon: React.FC<EnterButtonIconProps> = ({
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
        d='M4.8 4.56c0-1.366 1.476-2.21 2.636-1.507l12.64 7.656c.965.585.965 1.998 0 2.583l-12.64 7.655c-1.16.703-2.636-.141-2.636-1.507z'
      />
    </svg>
  );
};

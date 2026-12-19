import React from 'react';

export interface EnterButtonLineIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const EnterButtonLineIcon: React.FC<EnterButtonLineIconProps> = ({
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
        d='M4.8 4.56c0-1.366 1.477-2.21 2.637-1.507l12.639 7.656c.965.585.965 1.998 0 2.582l-12.64 7.656-.11.061c-1.141.588-2.526-.245-2.526-1.568zm1.75 14.878 12.28-7.437L6.55 4.562z'
      />
    </svg>
  );
};

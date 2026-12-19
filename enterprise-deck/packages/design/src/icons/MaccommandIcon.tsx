import React from 'react';

export interface MaccommandIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const MaccommandIcon: React.FC<MaccommandIconProps> = ({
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
        d='M9.085 14.916H6.93a2.155 2.155 0 1 0 2.155 2.154zm10.14 2.154c0-1.19-.964-2.155-2.155-2.155h-2.155v2.155a2.155 2.155 0 1 0 4.31 0m-8.366-3.93h2.282v-2.28h-2.282zM9.085 6.93A2.155 2.155 0 1 0 6.93 9.085h2.155zm10.14 0a2.155 2.155 0 0 0-4.31 0v2.155h2.155c1.19 0 2.155-.965 2.155-2.155m1.775 0a3.93 3.93 0 0 1-3.93 3.93h-2.155v2.28h2.155a3.93 3.93 0 1 1-3.93 3.93v-2.155h-2.28v2.155a3.93 3.93 0 1 1-3.93-3.93h2.155v-2.28H6.93a3.93 3.93 0 1 1 3.93-3.93v2.155h2.28V6.93a3.93 3.93 0 0 1 7.86 0'
      />
    </svg>
  );
};

import React from 'react';

export interface PiColorIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const PiColorIcon: React.FC<PiColorIconProps> = ({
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
      viewBox='0 0 800 800'
      {...props}
    >
      <rect width='800' height='800' rx='160' />
      <path
        fill='#fff'
        fillRule='evenodd'
        d='M165.29 165.29h352.07V400H400v117.36H282.65v117.36H165.29Zm117.36 117.36V400H400V282.65Z'
      />
      <path fill='#fff' d='M517.36 400h117.36v234.72H517.36Z' />
    </svg>
  );
};

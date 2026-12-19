import React from 'react';

export interface PaidUpgradeIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const PaidUpgradeIcon: React.FC<PaidUpgradeIconProps> = ({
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

        d='M10.793 2.7a2.5 2.5 0 0 1 3.34 0l5.703 5.12c.852.766.31 2.18-.835 2.18h-3.037v2c0 5.522-4.478 10-10 10H5a.5.5 0 0 1-.294-.905l.138-.1a10 10 0 0 0 4.119-8.087V10H5.927C4.78 10 4.238 8.586 5.09 7.82z'
      />
    </svg>
  );
};

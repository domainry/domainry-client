import React from 'react';

export interface UserEmptyIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const UserEmptyIcon: React.FC<UserEmptyIconProps> = ({
  size = 28,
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
      viewBox='0 0 28 28'
      {...props}
    >
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M14 7.233a4.433 4.433 0 1 1 0 8.866 4.433 4.433 0 0 1 0-8.866M14 9.1a2.567 2.567 0 1 0 0 5.134A2.567 2.567 0 0 0 14 9.1'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M14 2.566c6.314 0 11.433 5.12 11.433 11.434S20.314 25.432 14 25.432 2.567 20.314 2.567 14C2.567 7.684 7.686 2.566 14 2.566M14 19.6c-1.957 0-3.7.928-4.81 2.368a.234.234 0 0 0 .07.345A9.5 9.5 0 0 0 14 23.566a9.5 9.5 0 0 0 4.74-1.254.234.234 0 0 0 .07-.345A6.06 6.06 0 0 0 14 19.599m0-15.166a9.567 9.567 0 0 0-6.651 16.442.233.233 0 0 0 .347-.026A7.92 7.92 0 0 1 14 17.733a7.92 7.92 0 0 1 6.304 3.116.233.233 0 0 0 .348.026A9.567 9.567 0 0 0 14 4.432'
        clipRule='evenodd'
      />
    </svg>
  );
};

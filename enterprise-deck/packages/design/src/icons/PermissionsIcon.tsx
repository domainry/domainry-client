import React from 'react';

export interface PermissionsIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const PermissionsIcon: React.FC<PermissionsIconProps> = ({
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
        d='M12 7a3.3 3.3 0 0 1 .8 6.503V15h.6a.8.8 0 0 1 0 1.6h-.9a1.3 1.3 0 0 1-1.3-1.3v-1.798A3.301 3.301 0 0 1 12 7m0 1.6a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M10.593 2.727a5.8 5.8 0 0 1 2.813 0l4.967 1.241A3.204 3.204 0 0 1 20.8 7.077v4.047c0 5.028-3.299 9.46-8.115 10.905a2.4 2.4 0 0 1-1.372 0A11.39 11.39 0 0 1 3.2 11.124V7.077c0-1.47 1-2.752 2.427-3.109zm2.426 1.552a4.2 4.2 0 0 0-2.038 0L6.015 5.521A1.604 1.604 0 0 0 4.8 7.077v4.047a9.79 9.79 0 0 0 6.973 9.373.8.8 0 0 0 .454 0 9.79 9.79 0 0 0 6.973-9.373V7.077c0-.736-.5-1.377-1.215-1.556z'
        clipRule='evenodd'
      />
    </svg>
  );
};

import React from 'react';

export interface SelectedOkIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SelectedOkIcon: React.FC<SelectedOkIconProps> = ({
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
        d='M17.2 3A3.8 3.8 0 0 1 21 6.8v10.4a3.8 3.8 0 0 1-3.8 3.8H6.8A3.8 3.8 0 0 1 3 17.2V6.8A3.8 3.8 0 0 1 6.8 3zm-.455 5.614a.8.8 0 0 0-1.13.041l-4.847 5.212a.2.2 0 0 1-.293 0l-1.688-1.82a.8.8 0 0 0-1.174 1.088l1.689 1.82a1.8 1.8 0 0 0 2.638.001l4.846-5.21a.8.8 0 0 0-.04-1.132'
        clipRule='evenodd'
      />
    </svg>
  );
};

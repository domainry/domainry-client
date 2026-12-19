import React from 'react';

export interface NotSelectedHoverIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const NotSelectedHoverIcon: React.FC<NotSelectedHoverIconProps> = ({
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

        d='M21 17.2a3.8 3.8 0 0 1-3.8 3.8H6.8A3.8 3.8 0 0 1 3 17.2V6.8A3.8 3.8 0 0 1 6.8 3h10.4A3.8 3.8 0 0 1 21 6.8z'
      />
      <path
        fill='currentColor'

        d='M19.4 6.8a2.2 2.2 0 0 0-2.2-2.2H6.8a2.2 2.2 0 0 0-2.2 2.2v10.4a2.2 2.2 0 0 0 2.2 2.2h10.4a2.2 2.2 0 0 0 2.2-2.2zM21 17.2a3.8 3.8 0 0 1-3.8 3.8H6.8A3.8 3.8 0 0 1 3 17.2V6.8A3.8 3.8 0 0 1 6.8 3h10.4A3.8 3.8 0 0 1 21 6.8z'
      />
    </svg>
  );
};

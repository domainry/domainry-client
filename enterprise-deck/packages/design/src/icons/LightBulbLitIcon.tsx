import React from 'react';

export interface LightBulbLitIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const LightBulbLitIcon: React.FC<LightBulbLitIconProps> = ({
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
        d='M13.98 22.49a.5.5 0 0 1-.5.5h-2.96a.5.5 0 0 1-.5-.5v-.75a.5.5 0 0 1 .5-.5h2.96a.5.5 0 0 1 .5.5zM14.88 19.75a.5.5 0 0 1-.5.5H9.62a.5.5 0 0 1-.5-.5V19a.5.5 0 0 1 .5-.5h4.76a.5.5 0 0 1 .5.5zM7.144 5.233c2.683-2.637 7.029-2.637 9.712 0a6.7 6.7 0 0 1 0 9.588l-1.278 1.255a.4.4 0 0 0-.093.141l-.254.657a.4.4 0 0 1-.518.228l-.886-.344a.4.4 0 0 1-.228-.518l.355-.91a.9.9 0 0 1 .202-.309l1.473-1.448a4.95 4.95 0 0 0 0-7.092c-2.003-1.968-5.255-1.968-7.258 0a4.95 4.95 0 0 0 0 7.092l1.473 1.448a.9.9 0 0 1 .202.308l.355.911a.4.4 0 0 1-.228.518l-.886.344a.4.4 0 0 1-.518-.228l-.255-.657a.4.4 0 0 0-.093-.14L7.144 14.82a6.7 6.7 0 0 1 0-9.588M4 10.375a.5.5 0 0 1-.5.5h-1a.5.5 0 0 1-.5-.5v-.75a.5.5 0 0 1 .5-.5h1a.5.5 0 0 1 .5.5zM22 10.375a.5.5 0 0 1-.5.5h-1a.5.5 0 0 1-.5-.5v-.75a.5.5 0 0 1 .5-.5h1a.5.5 0 0 1 .5.5zM6.608 3.371a.5.5 0 0 1 0 .707l-.53.53a.5.5 0 0 1-.707 0l-.707-.707a.5.5 0 0 1 0-.707l.53-.53a.5.5 0 0 1 .707 0zM19.336 3.194a.5.5 0 0 1 0 .707l-.707.707a.5.5 0 0 1-.707 0l-.53-.53a.5.5 0 0 1 0-.707l.707-.707a.5.5 0 0 1 .707 0zM12.875 1.5a.5.5 0 0 1-.5.5h-.75a.5.5 0 0 1-.5-.5v-1a.5.5 0 0 1 .5-.5h.75a.5.5 0 0 1 .5.5z'
      />
    </svg>
  );
};

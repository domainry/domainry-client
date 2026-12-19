import React from 'react';

export interface LightBulbNotLitIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const LightBulbNotLitIcon: React.FC<LightBulbNotLitIconProps> = ({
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
        d='M13.98 22.49a.5.5 0 0 1-.5.5h-2.96a.5.5 0 0 1-.5-.5v-.75a.5.5 0 0 1 .5-.5h2.96a.5.5 0 0 1 .5.5zM14.88 19.75a.5.5 0 0 1-.5.5H9.62a.5.5 0 0 1-.5-.5V19a.5.5 0 0 1 .5-.5h4.76a.5.5 0 0 1 .5.5zM7.143 5.234c2.684-2.638 7.03-2.638 9.713 0a6.7 6.7 0 0 1 0 9.588l-1.278 1.255a.4.4 0 0 0-.093.14l-.254.657a.4.4 0 0 1-.518.228l-.886-.344a.4.4 0 0 1-.228-.518l.355-.91a.9.9 0 0 1 .202-.308l1.473-1.449a4.95 4.95 0 0 0 0-7.091c-2.003-1.969-5.255-1.969-7.258 0a4.95 4.95 0 0 0 0 7.091l1.473 1.449a.9.9 0 0 1 .202.307l.355.911a.4.4 0 0 1-.228.518l-.886.345a.4.4 0 0 1-.518-.228l-.256-.658a.4.4 0 0 0-.092-.14L7.143 14.82a6.7 6.7 0 0 1 0-9.587'
      />
    </svg>
  );
};

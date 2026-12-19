import React from 'react';

export interface LoadingIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const LoadingIcon: React.FC<LoadingIconProps> = ({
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
      <circle cx='12' cy='12' r='7.5' stroke='currentColor' strokeOpacity='0.2' strokeWidth='3' />
      <circle
        cx='12'
        cy='12'
        r='7.5'
        stroke='currentColor'
        strokeDasharray='35.34 47.12'
        strokeWidth='3'
        transform='rotate(-90 12 12)'
      />
    </svg>
  );
};

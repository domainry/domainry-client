import React from 'react';

export interface ShiftIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ShiftIcon: React.FC<ShiftIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M19.957 10.215c.567.646.109 1.66-.752 1.66h-3.33v8.755a1 1 0 0 1-1 1h-5.75a1 1 0 0 1-1-1v-8.755h-3.33c-.86 0-1.32-1.014-.751-1.66l7.205-8.197a1 1 0 0 1 1.502 0zM6.5 10.125h3.375v9.755h4.25v-9.755H17.5L12 3.835z'
      />
    </svg>
  );
};

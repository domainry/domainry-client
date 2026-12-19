import React from 'react';

export interface TimeIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TimeIcon: React.FC<TimeIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M12 1.125c6.006 0 10.875 4.869 10.875 10.875S18.006 22.875 12 22.875 1.125 18.006 1.125 12 5.994 1.125 12 1.125m-.375 4a.5.5 0 0 0-.5.5V12c0 .331.187.634.483.782l4.336 2.168a.5.5 0 0 0 .671-.223l.335-.671a.5.5 0 0 0-.223-.671l-3.852-1.926V5.625a.5.5 0 0 0-.5-.5z'
        clipRule='evenodd'
      />
    </svg>
  );
};

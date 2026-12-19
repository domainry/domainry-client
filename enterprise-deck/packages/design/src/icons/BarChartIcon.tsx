import React from 'react';

export interface BarChartIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const BarChartIcon: React.FC<BarChartIconProps> = ({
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
        fillRule='evenodd'
        clipRule='evenodd'
        d='M12.7453 2.70001C14.2831 2.70001 15.5295 3.95369 15.5296 5.5V7.50001H18.2158C19.7533 7.50028 20.9999 8.75367 21 10.2998V18.2002C20.9998 19.7463 19.7532 20.9997 18.2158 21H5.78425C4.24657 21 3.00021 19.7464 3 18.2002V13.7998C3.0001 12.2535 4.2465 11 5.78425 11H8.46944V5.5C8.46953 3.95369 9.71594 2.70001 11.2537 2.70001H12.7453ZM5.78425 12.5996C5.12525 12.5996 4.59082 13.1372 4.59072 13.7998V18.2002C4.59093 18.8628 5.12532 19.3994 5.78425 19.3994H8.46944V12.5996H5.78425ZM11.2537 4.3C10.5947 4.3 10.0603 4.83734 10.0602 5.5V19.3994H13.9389V5.5C13.9388 4.83734 13.4043 4.3 12.7453 4.3H11.2537ZM15.5306 9.09962V19.3994H18.2158C18.8745 19.3992 19.4091 18.8626 19.4093 18.2002V10.2998C19.4092 9.63732 18.8745 9.09989 18.2158 9.09962H15.5306Z'
        fill='currentColor'

      />
    </svg>
  );
};

import React from 'react';

export interface PlusAddIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const PlusAddIcon: React.FC<PlusAddIconProps> = ({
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
      viewBox='0 0 16 16'
      {...props}
    >
      <path
        fill='currentColor'
        d='M7.99984 2.13354C8.29439 2.13354 8.53304 2.3722 8.53304 2.66675V7.33342C8.53304 7.40705 8.59287 7.46688 8.6665 7.46688H13.3332C13.6277 7.46688 13.8664 7.70553 13.8664 8.00008C13.8664 8.29463 13.6277 8.53328 13.3332 8.53328H8.6665C8.59287 8.53328 8.53304 8.59311 8.53304 8.66675V13.3334C8.53304 13.628 8.29439 13.8666 7.99984 13.8666C7.70529 13.8666 7.46663 13.628 7.46663 13.3334V8.66675C7.46663 8.59311 7.40681 8.53328 7.33317 8.53328H2.6665C2.37195 8.53328 2.1333 8.29463 2.1333 8.00008C2.1333 7.70553 2.37195 7.46688 2.6665 7.46688H7.33317C7.40681 7.46688 7.46663 7.40705 7.46663 7.33342V2.66675C7.46663 2.3722 7.70529 2.13354 7.99984 2.13354Z'
      />
    </svg>
  );
};

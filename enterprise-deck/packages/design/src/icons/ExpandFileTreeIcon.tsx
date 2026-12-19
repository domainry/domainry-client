import React from 'react';

export interface ExpandFileTreeIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ExpandFileTreeIcon: React.FC<ExpandFileTreeIconProps> = ({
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

        d='M13.3335 2.1333C13.0389 2.1333 12.8003 2.37195 12.8003 2.6665V13.3332C12.8003 13.6277 13.0389 13.8664 13.3335 13.8664C13.628 13.8664 13.8667 13.6277 13.8667 13.3332V2.6665C13.8667 2.37195 13.628 2.1333 13.3335 2.1333Z'
      />
      <path
        fill='currentColor'

        d='M6.37712 3.62288C6.16884 3.4146 5.83149 3.4146 5.62321 3.62288C5.41493 3.83116 5.41493 4.16851 5.62321 4.37679L8.48519 7.23877C8.52323 7.27685 8.53435 7.3342 8.51383 7.38395C8.49321 7.43374 8.44468 7.46659 8.39079 7.46663H2.66683C2.37228 7.46663 2.13363 7.70529 2.13363 7.99984C2.13363 8.29439 2.37228 8.53304 2.66683 8.53304H8.39079C8.44468 8.53308 8.49321 8.56593 8.51383 8.61572C8.53435 8.66548 8.52323 8.72282 8.48519 8.76091L5.62321 11.6229C5.41493 11.8312 5.41493 12.1685 5.62321 12.3768C5.83149 12.5851 6.16884 12.5851 6.37712 12.3768L10.3771 8.37679C10.5854 8.16851 10.5854 7.83116 10.3771 7.62288L6.37712 3.62288Z'
      />
    </svg>
  );
};

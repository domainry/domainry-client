import React from 'react';

export interface AheadIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const AheadIcon: React.FC<AheadIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M12.4336 4.43433C12.746 4.12191 13.252 4.12191 13.5645 4.43433L20.5645 11.4343C20.8768 11.7468 20.8769 12.2528 20.5645 12.5652L13.5645 19.5652C13.2521 19.8776 12.746 19.8775 12.4336 19.5652C12.1212 19.2528 12.1212 18.7467 12.4336 18.4343L18.0684 12.7996H3.99902C3.55722 12.7996 3.19925 12.4416 3.19922 11.9998C3.19922 11.5579 3.5572 11.2 3.99902 11.2H18.0684L12.4336 5.56519C12.1212 5.25277 12.1212 4.74675 12.4336 4.43433Z'
        fill='currentColor'

      />
    </svg>
  );
};

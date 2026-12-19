import React from 'react';

export interface OrderedSortIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const OrderedSortIcon: React.FC<OrderedSortIconProps> = ({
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
      <g fill='currentColor'  clipPath='url(#ordered-sort-clip0_281_6)'>
        <path d='M5.386 13.2A2.226 2.226 0 0 1 7.6 15.428c0 .564-.214 1.117-.604 1.533l-1.35 1.44H7.2A.8.8 0 0 1 7.2 20H3.8a.8.8 0 0 1-.583-1.347l2.612-2.787a.65.65 0 0 0 .172-.438.627.627 0 0 0-.615-.628.62.62 0 0 0-.435.18l-.586.585a.8.8 0 1 1-1.13-1.13l.585-.586a2.22 2.22 0 0 1 1.566-.649M20.3 17.2a.8.8 0 0 1 0 1.6h-8.7a.8.8 0 0 1 0-1.6zM20.3 11.2a.8.8 0 0 1 0 1.6h-8.7a.8.8 0 0 1 0-1.6zM5.401 4a.8.8 0 0 1 .8.8V9H6.6a.8.8 0 0 1 0 1.6H4.2a.8.8 0 1 1 0-1.6h.4V5.6h-.2a.8.8 0 1 1 0-1.6zM20.3 5.2a.8.8 0 0 1 0 1.6h-8.7a.8.8 0 0 1 0-1.6z' />
      </g>
      <defs>
        <clipPath id='ordered-sort-clip0_281_6'>
          <path fill='currentColor' d='M0 0h24v24H0z' />
        </clipPath>
      </defs>
    </svg>
  );
};

import React from 'react';

export interface FilterFunnelIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const FilterFunnelIcon: React.FC<FilterFunnelIconProps> = ({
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
      viewBox='0 0 12 13'
      {...props}
    >
      <path
        fill='currentColor'
        fillRule='evenodd'
        clipRule='evenodd'
        d='M9.86654 0C10.8975 0 11.7331 0.835605 11.7331 1.86654V2.61003C11.7331 3.13595 11.5115 3.63776 11.1224 3.99154L8.32812 6.53125C8.16149 6.68286 8.06641 6.89776 8.06641 7.12305V11.1211C8.06641 12.0131 7.12791 12.5934 6.33008 12.1947L4.33008 11.1947C3.92354 10.9914 3.66667 10.5756 3.66667 10.1211V7.12305C3.66667 6.89776 3.57158 6.68286 3.40495 6.53125L0.610677 3.99154C0.221525 3.63776 0 3.13595 0 2.61003V1.86654C0 0.835605 0.835605 0 1.86654 0H9.86654ZM1.86654 1.06641C1.42471 1.06641 1.06641 1.42471 1.06641 1.86654V2.61003C1.06641 2.83532 1.16149 3.05022 1.32812 3.20182L4.1224 5.74154C4.51155 6.09531 4.73307 6.59712 4.73307 7.12305V10.1211C4.73307 10.1715 4.76164 10.2176 4.80664 10.2402L6.80664 11.2402C6.84797 11.2609 6.89754 11.2587 6.93685 11.2344C6.97601 11.2101 7 11.1672 7 11.1211V7.12305C7 6.59712 7.22152 6.09531 7.61068 5.74154L10.4049 3.20182C10.5716 3.05022 10.6667 2.83532 10.6667 2.61003V1.86654C10.6667 1.42471 10.3084 1.06641 9.86654 1.06641H1.86654Z'
      />
    </svg>
  );
};

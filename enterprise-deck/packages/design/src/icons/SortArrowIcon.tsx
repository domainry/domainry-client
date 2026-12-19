import React from 'react';

export interface SortArrowIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SortArrowIcon: React.FC<SortArrowIconProps> = ({
  size = 12,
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
      viewBox='0 0 12 12'
      {...props}
    >
      <path
        fill='currentColor'
        d='M9.05564 3.5C9.41612 3.5 9.62606 3.91725 9.417 4.21817L6.62724 8.23366C6.46087 8.40415 6.23529 8.5 6 8.5C5.76471 8.5 5.53913 8.40415 5.37276 8.23366L2.583 4.21817C2.37394 3.91725 2.58388 3.5 2.94436 3.5H9.05564Z'
      />
    </svg>
  );
};

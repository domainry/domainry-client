import React from 'react';

export interface ArrowRightFilledIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ArrowRightFilledIcon: React.FC<ArrowRightFilledIconProps> = ({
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
        fill='currentColor'
        fillRule='evenodd'
        clipRule='evenodd'
        d='M6 22a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4zm6.884-5.975a.4.4 0 0 0 .566 0l3.767-3.767a.78.78 0 0 0 0-1.1L13.45 7.392a.4.4 0 0 0-.566 0l-.534.534a.4.4 0 0 0 0 .565l2.44 2.44H6.956a.4.4 0 0 0-.4.4v.755a.4.4 0 0 0 .4.4h7.835l-2.44 2.44a.4.4 0 0 0 0 .565z'
      />
    </svg>
  );
};

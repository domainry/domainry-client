import React from 'react';

export interface AccountIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const AccountIcon: React.FC<AccountIconProps> = ({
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
        d='M12 2c5.523 0 10 4.477 10 10s-4.477 10-10 10S2 17.523 2 12 6.477 2 12 2m0 12.5a6.4 6.4 0 0 0-5.762 3.61A8.37 8.37 0 0 0 12 20.4c2.23 0 4.256-.872 5.76-2.29A6.4 6.4 0 0 0 12 14.5m0-10.9a8.4 8.4 0 0 0-6.88 13.216 8.02 8.02 0 0 1 4.545-3.569 4 4 0 1 1 4.668 0 8.02 8.02 0 0 1 4.546 3.568A8.36 8.36 0 0 0 20.399 12 8.4 8.4 0 0 0 12 3.6m0 4a2.4 2.4 0 1 0 .001 4.801A2.4 2.4 0 0 0 12 7.6'
        clipRule='evenodd'
      />
    </svg>
  );
};

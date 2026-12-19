import React from 'react';

export interface PublishBusyIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const PublishBusyIcon: React.FC<PublishBusyIconProps> = ({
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
      viewBox='0 0 12.5 12.5'
      {...props}
    >
      <path
        d='M7.18689 4.375C7.70466 4.375 8.12439 4.79473 8.12439 5.3125V7.1875C8.12439 7.70527 7.70466 8.125 7.18689 8.125H5.31189C4.79412 8.125 4.37439 7.70527 4.37439 7.1875V5.3125C4.37439 4.79473 4.79412 4.375 5.31189 4.375H7.18689Z'
        fill='currentColor'
      />
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M6.25 0C9.70168 0.0000660375 12.4999 2.79832 12.5 6.25C12.4999 9.70168 9.70168 12.4999 6.25 12.5C2.79826 12.5 0.0000660365 9.70172 0 6.25C0.0000657131 2.79828 2.79826 0 6.25 0ZM6.25 0.999756C3.35055 0.999756 0.999822 3.35056 0.999756 6.25C0.999822 9.14944 3.35055 11.4996 6.25 11.4996C9.1494 11.4996 11.4996 9.1494 11.4996 6.25C11.4996 3.3506 9.1494 0.999822 6.25 0.999756Z'
        fill='currentColor'
      />
    </svg>
  );
};

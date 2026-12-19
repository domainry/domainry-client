import React from 'react';

export interface PublishIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const PublishIcon: React.FC<PublishIconProps> = ({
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
        d='M19.0388 2.08302C20.8075 1.53337 22.4673 3.19314 21.9177 4.96192L17.1403 20.3359C16.5431 22.2576 13.9404 22.5399 12.945 20.791L9.41375 14.5869L3.20965 11.0557C1.46073 10.0603 1.74304 7.45752 3.66473 6.86036L19.0388 2.08302ZM10.9968 14.1338L14.3356 20C14.6387 20.5317 15.4301 20.4458 15.612 19.8613L20.2731 4.85743L10.9968 14.1338ZM4.13934 8.3877C3.55447 8.56945 3.46839 9.3621 4.00067 9.66505L9.8659 13.002L19.1432 3.72462L4.13934 8.3877Z'
        fill='currentColor'

      />
    </svg>
  );
};

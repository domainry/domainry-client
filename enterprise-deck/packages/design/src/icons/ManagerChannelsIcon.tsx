import React from 'react';

export interface ManagerChannelsIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ManagerChannelsIcon: React.FC<ManagerChannelsIconProps> = ({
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
        d='M16.823 3.61a.8.8 0 0 1 1.555.38l-.88 3.61H20.2a.8.8 0 0 1 0 1.6h-3.093l-1.366 5.6h4.46a.8.8 0 0 1 0 1.6h-4.85l-.973 3.99a.8.8 0 0 1-1.555-.38l.881-3.61H8.151l-.973 3.99a.8.8 0 0 1-1.555-.38l.88-3.61H3.8a.8.8 0 0 1 0-1.6h3.094L8.26 9.2H3.8a.8.8 0 1 1 0-1.6h4.85l.973-3.99a.8.8 0 0 1 1.555.38l-.881 3.61h5.554zM9.907 9.2l-1.366 5.6h5.553l1.366-5.6z'
        clipRule='evenodd'
      />
    </svg>
  );
};

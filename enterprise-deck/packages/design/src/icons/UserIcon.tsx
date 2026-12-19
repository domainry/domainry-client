import React from 'react';

export interface UserIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const UserIcon: React.FC<UserIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M12 3a4.8 4.8 0 0 1 3.018 8.531A8.803 8.803 0 0 1 20.8 19.8a.8.8 0 1 1-1.6 0 7.2 7.2 0 0 0-14.4 0 .8.8 0 1 1-1.6 0c0-3.8 2.408-7.037 5.781-8.269A4.8 4.8 0 0 1 12 3Zm0 1.6a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4Z'
        clipRule='evenodd'
      />
    </svg>
  );
};

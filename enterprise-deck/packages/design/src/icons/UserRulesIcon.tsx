import React from 'react';

export interface UserRulesIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const UserRulesIcon: React.FC<UserRulesIconProps> = ({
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
        d='M12 3a4.8 4.8 0 0 1 0 9.6 7.2 7.2 0 0 0-7.2 7.2.8.8 0 1 1-1.6 0c0-3.8 2.408-7.037 5.781-8.269A4.8 4.8 0 0 1 12 3m0 1.6a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'

        d='M20.2 19a.8.8 0 0 1 0 1.6h-6a.8.8 0 1 1 0-1.6zM20.2 15a.8.8 0 0 1 0 1.6h-6a.8.8 0 1 1 0-1.6z'
      />
    </svg>
  );
};

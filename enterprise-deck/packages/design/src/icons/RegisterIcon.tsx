import React from 'react';

export interface RegisterIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const RegisterIcon: React.FC<RegisterIconProps> = ({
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
        d='M17.8 13.6a.8.8 0 0 1 .8.8v2.2h2.2a.8.8 0 1 1 0 1.6h-2.2v2.2a.8.8 0 0 1-1.6 0v-2.2h-2.2a.8.8 0 0 1 0-1.6H17v-2.2a.8.8 0 0 1 .8-.8'
      />
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M12 3a4.8 4.8 0 0 1 0 9.6 7.2 7.2 0 0 0-7.2 7.2.8.8 0 1 1-1.6 0c0-3.8 2.408-7.037 5.781-8.269A4.8 4.8 0 0 1 12 3m0 1.6a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4'
        clipRule='evenodd'
      />
    </svg>
  );
};

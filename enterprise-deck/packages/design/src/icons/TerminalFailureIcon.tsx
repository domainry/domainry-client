import React from 'react';

export interface TerminalFailureIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TerminalFailureIcon: React.FC<TerminalFailureIconProps> = ({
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

        d='M14.233 8.633a.8.8 0 0 1 1.132 1.13L13.13 12l2.236 2.236a.8.8 0 0 1-1.13 1.131l-2.237-2.236-2.23 2.23a.801.801 0 0 1-1.131-1.132l2.23-2.23-2.23-2.228A.8.8 0 0 1 9.77 8.64l2.228 2.228z'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M12.001 2c5.523 0 10 4.477 10 10s-4.477 10-10 10-10-4.477-10-10 4.477-10 10-10m0 1.6a8.4 8.4 0 1 0 0 16.801 8.4 8.4 0 0 0 0-16.801'
        clipRule='evenodd'
      />
    </svg>
  );
};

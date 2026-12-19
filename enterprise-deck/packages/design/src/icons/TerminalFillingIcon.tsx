import React from 'react';

export interface TerminalFillingIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TerminalFillingIcon: React.FC<TerminalFillingIconProps> = ({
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
        d='M20.2041 2.01074C21.2128 2.113 22 2.96435 22 4V20L21.9893 20.2041C21.8938 21.1457 21.1457 21.8938 20.2041 21.9893L20 22H4C2.96435 22 2.113 21.2128 2.01074 20.2041L2 20V4C2 2.89543 2.89543 2 4 2H20L20.2041 2.01074ZM9.75 14C9.47386 14 9.25 14.2239 9.25 14.5V15.25C9.25 15.5261 9.47386 15.75 9.75 15.75H14.25C14.5261 15.75 14.75 15.5261 14.75 15.25V14.5C14.75 14.2239 14.5261 14 14.25 14H9.75ZM7.70996 6.5166C7.4579 6.27224 7.05364 6.28322 6.81543 6.54102L6.51562 6.86621C6.28821 7.11287 6.29577 7.49537 6.5332 7.73242L7.9043 9.10156L7.81543 9.19043L6.55176 10.4512C6.3081 10.6946 6.30809 11.0896 6.55078 11.334L6.90332 11.6895C7.14705 11.934 7.54363 11.9353 7.78809 11.6914L9.92871 9.55176C10.1751 9.30529 10.1715 8.90411 9.92188 8.66113L7.70996 6.5166Z'
        clipRule='evenodd'
      />
    </svg>
  );
};

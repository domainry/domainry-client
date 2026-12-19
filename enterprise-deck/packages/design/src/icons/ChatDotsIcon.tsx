import React from 'react';

export interface ChatDotsIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ChatDotsIcon: React.FC<ChatDotsIconProps> = ({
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
      viewBox='0 0 12.8333 12.25'
      {...props}
    >
      <path
        fill='currentColor'
        d='M3.90845 5.39583C3.90845 5.84688 3.54116 6.21418 3.09011 6.21418H3.09155C2.6405 6.21418 2.2732 5.84688 2.2732 5.39583C2.2732 4.94479 2.6405 4.57749 3.09155 4.57749H3.09011C3.54116 4.57749 3.90845 4.94479 3.90845 5.39583Z'
      />
      <path
        fill='currentColor'
        d='M6.82511 5.39583C6.82511 5.84688 6.45782 6.21418 6.00677 6.21418H6.00822C5.55717 6.21418 5.18987 5.84688 5.18987 5.39583C5.18987 4.94479 5.55717 4.57749 6.00822 4.57749H6.00677C6.45782 4.57749 6.82511 4.94479 6.82511 5.39583Z'
      />
      <path
        fill='currentColor'
        d='M9.74178 5.39583C9.74178 5.84688 9.37448 6.21418 8.92344 6.21418H8.92489C8.47384 6.21418 8.10654 5.84688 8.10654 5.39583C8.10654 4.94479 8.47384 4.57749 8.92489 4.57749H8.92344C9.37448 4.57749 9.74178 4.94479 9.74178 5.39583Z'
      />
      <path
        fill='currentColor'
        fillRule='evenodd'
        clipRule='evenodd'
        d='M6.41667 0C9.96049 0 12.8333 2.74226 12.8333 6.125C12.8333 7.71199 12.2142 9.15521 11.2028 10.2355L12.2395 12.25H6.41667C2.87284 12.25 0 9.50774 0 6.125C0 2.74226 2.87284 0 6.41667 0ZM6.41667 1.08333C3.47197 1.08333 1.08333 3.34551 1.08333 6.125C1.08333 8.90449 3.47197 11.1667 6.41667 11.1667H10.7327L10.0638 9.87289L10.3931 9.53411C11.2892 8.61007 11.75 7.42127 11.75 6.125C11.75 3.34551 9.36136 1.08333 6.41667 1.08333Z'
      />
    </svg>
  );
};

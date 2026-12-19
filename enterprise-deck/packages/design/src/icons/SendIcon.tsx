import React from 'react';

export interface SendIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SendIcon: React.FC<SendIconProps> = ({ size = 24, className = '', ...props }) => {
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
        fillRule='evenodd'
        clipRule='evenodd'
        d='M12 2C17.5228 2.00002 22 6.47717 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2ZM12.4238 8.07617C12.1895 7.84187 11.8105 7.84189 11.5762 8.07617L8.57617 11.0762C8.34186 11.3105 8.34186 11.6895 8.57617 11.9238C8.81049 12.1581 9.18953 12.1581 9.42383 11.9238L11.4004 9.94727V15.5C11.4004 15.8314 11.6686 16.0996 12 16.0996C12.3313 16.0996 12.5996 15.8313 12.5996 15.5V9.94727L14.5762 11.9238C14.8105 12.1581 15.1895 12.1581 15.4238 11.9238C15.6581 11.6895 15.6581 11.3105 15.4238 11.0762L12.4238 8.07617Z'
        fill='currentColor'

      />
    </svg>
  );
};

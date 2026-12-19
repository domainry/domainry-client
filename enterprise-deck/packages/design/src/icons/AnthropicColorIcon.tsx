import React from 'react';

export interface AnthropicColorIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const AnthropicColorIcon: React.FC<AnthropicColorIconProps> = ({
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
      viewBox='0 0 24 24'
      fill='none'
      xmlns='http://www.w3.org/2000/svg'
      {...props}
    >
      <g clipPath='url(#clip0_7261_30967)'>
        <path
          fillRule='evenodd'
          clipRule='evenodd'
          d='M16 19.5H12.5L11.6406 17H5.35938L4.5 19.5H1L6.5 3.5H10.5L16 19.5ZM6.5625 13.5H10.4375L8.5 7.86328L6.5625 13.5Z'
          fill='currentColor'
        />
        <path d='M17.5 3.5L23 19.5H19.5L14 3.5H17.5Z' fill='currentColor' />
      </g>
      <defs>
        <clipPath id='clip0_7261_30967'>
          <rect width='24' height='24' fill='white' />
        </clipPath>
      </defs>
    </svg>
  );
};

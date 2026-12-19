import React from 'react';

export interface OpenRouterColorIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const OpenRouterColorIcon: React.FC<OpenRouterColorIconProps> = ({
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
      <g clipPath='url(#clip0_7261_30981)'>
        <path
          d='M22 6.70588L16.2105 10.4118V8.29412H14.7303C13.9059 8.29412 13.095 8.51037 12.3793 8.92176L7.13158 11.939C7.09417 11.9605 7.05521 11.9791 7.01748 12C7.05521 12.0209 7.09417 12.0395 7.13158 12.061L12.3793 15.0782C13.095 15.4896 13.9059 15.7059 14.7303 15.7059H16.2105V13.5882L22 17.2941L16.2105 21V18.8824H14.7303C13.3564 18.8824 12.0056 18.5216 10.8127 17.8359L5.56394 14.8187C5.23352 14.6288 4.88131 14.4803 4.51542 14.3751L2 13.8023V10.1967L4.51542 9.62489C4.88131 9.51973 5.23352 9.37115 5.56394 9.1813L10.8127 6.16406C12.0056 5.47841 13.3564 5.11765 14.7303 5.11765H16.2105V3L22 6.70588Z'
          fill='currentColor'
        />
      </g>
      <defs>
        <clipPath id='clip0_7261_30981'>
          <rect width='24' height='24' fill='white' />
        </clipPath>
      </defs>
    </svg>
  );
};

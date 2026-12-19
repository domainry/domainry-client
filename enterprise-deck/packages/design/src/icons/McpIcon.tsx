import React from 'react';

export interface McpIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const McpIcon: React.FC<McpIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M18.046 11.093a.83.83 0 0 1 0 1.185l-4.492 4.443a4.59 4.59 0 0 1-6.44 0 4.467 4.467 0 0 1 0-6.368l4.493-4.443a.853.853 0 0 1 1.198 0 .83.83 0 0 1 0 1.185l-4.493 4.442a2.806 2.806 0 0 0 0 4 2.88 2.88 0 0 0 4.044 0l4.492-4.444a.854.854 0 0 1 1.198 0'
      />
      <path
        fill='currentColor'

        d='M20.666 8.502a4.467 4.467 0 0 1 0 6.367l-5.615 5.554a.73.73 0 0 0 0 1.037l1.123 1.11a.83.83 0 0 1 0 1.185.853.853 0 0 1-1.198 0l-1.123-1.111a2.39 2.39 0 0 1 0-3.406l5.616-5.553a2.806 2.806 0 0 0 0-3.999 2.88 2.88 0 0 0-4.044 0l-4.492 4.443a.853.853 0 0 1-1.198 0 .83.83 0 0 1 0-1.184l4.493-4.443a2.806 2.806 0 0 0 0-3.999 2.88 2.88 0 0 0-4.044 0l-6.738 6.664a.854.854 0 0 1-1.198 0 .83.83 0 0 1 0-1.184l6.739-6.664a4.59 4.59 0 0 1 6.438 0 4.46 4.46 0 0 1 1.27 3.927 4.58 4.58 0 0 1 3.971 1.256'
      />
    </svg>
  );
};

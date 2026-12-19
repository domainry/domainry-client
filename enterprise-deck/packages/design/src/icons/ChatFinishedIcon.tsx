import React from 'react';

export interface ChatFinishedIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ChatFinishedIcon: React.FC<ChatFinishedIconProps> = ({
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
        d='M20.5 2.625A2.375 2.375 0 0 1 22.875 5v16.777a.5.5 0 0 1-.37.483l-1.036.277a.5.5 0 0 1-.378-.049l-4.574-2.613H3.5A2.375 2.375 0 0 1 1.125 17.5V5A2.375 2.375 0 0 1 3.5 2.625zm-4.125 4.512a.46.46 0 0 0-.653 0l-5.693 5.749-1.75-1.77a.46.46 0 0 0-.654 0l-.49.495a.47.47 0 0 0 0 .66l2.567 2.592a.46.46 0 0 0 .654 0l6.508-6.573a.47.47 0 0 0 0-.66z'
      />
    </svg>
  );
};

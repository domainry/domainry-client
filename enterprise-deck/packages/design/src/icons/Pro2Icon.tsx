import React from 'react';

export interface Pro2IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Pro2Icon: React.FC<Pro2IconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M16.33 3c.643 0 1.26.259 1.71.717l4.532 4.605a2.4 2.4 0 0 1 .009 3.358l-8.862 9.1a2.4 2.4 0 0 1-3.44 0l-8.86-9.1a2.4 2.4 0 0 1 .01-3.358l4.53-4.605A2.4 2.4 0 0 1 7.67 3zM10.5 5.8a.6.6 0 0 0-.59.49l-.42 2.222a.6.6 0 0 1-.479.478l-2.222.42a.602.602 0 0 0 0 1.18l2.222.42a.6.6 0 0 1 .479.478l.42 2.223a.601.601 0 0 0 1.18 0l.42-2.223a.6.6 0 0 1 .478-.478l2.223-.42-.002-.001a.6.6 0 0 0 .002-1.179l-2.223-.42a.6.6 0 0 1-.479-.478l-.42-2.223a.6.6 0 0 0-.59-.49'
        clipRule='evenodd'
      />
    </svg>
  );
};

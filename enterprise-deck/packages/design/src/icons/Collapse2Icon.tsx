import React from 'react';

export interface Collapse2IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Collapse2Icon: React.FC<Collapse2IconProps> = ({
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

        d='M10.728 14.142a1.8 1.8 0 0 1 2.544 0l4.293 4.293a.8.8 0 1 1-1.13 1.13l-4.293-4.292a.2.2 0 0 0-.284 0l-4.293 4.293a.8.8 0 1 1-1.13-1.131zM16.435 4.435a.8.8 0 1 1 1.13 1.13l-4.293 4.293a1.8 1.8 0 0 1-2.545 0L6.435 5.565a.8.8 0 1 1 1.13-1.13l4.293 4.293a.2.2 0 0 0 .284 0z'
      />
    </svg>
  );
};

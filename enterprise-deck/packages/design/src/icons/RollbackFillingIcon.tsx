import React from 'react';

export interface RollbackFillingIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const RollbackFillingIcon: React.FC<RollbackFillingIconProps> = ({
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
        d='M17.2 3A3.8 3.8 0 0 1 21 6.8v10.4a3.8 3.8 0 0 1-3.8 3.8H6.8A3.8 3.8 0 0 1 3 17.2V6.8A3.8 3.8 0 0 1 6.8 3zm-6.46 3.68a.75.75 0 0 0-1.06-.02l-2.7 2.6-.006.005q-.024.026-.045.053-.027.03-.05.06a.75.75 0 0 0 .089.95L9.67 13.03a.75.75 0 0 0 1.06-1.06l-1.42-1.42h4.24a2.4 2.4 0 0 1 0 4.8H12a.75.75 0 0 0 0 1.5h1.55a3.9 3.9 0 1 0 0-7.8H9.36l1.36-1.31a.75.75 0 0 0 .02-1.06'
        clipRule='evenodd'
      />
    </svg>
  );
};

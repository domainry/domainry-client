import React from 'react';

export interface Union1IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Union1Icon: React.FC<Union1IconProps> = ({ size = 24, className = '', ...props }) => {
  const sizeProps =
    typeof size === 'number' ? { width: size, height: size } : { width: size, height: size };

  return (
    <svg
      className={className}
      {...sizeProps}
      xmlns='http://www.w3.org/2000/svg'
      fill='none'
      viewBox='0 0 18 18'
      {...props}
    >
      <path
        fill='currentColor'
        d='M6.7 13.1a.8.8 0 0 1 .8-.8h3a.8.8 0 0 1 0 1.6h-3a.8.8 0 0 1-.8-.8M6.7 4.9a.8.8 0 0 1 .8-.8h.7v-.7a.8.8 0 1 1 1.6 0v.7h.7a.8.8 0 0 1 0 1.6h-.7v.7a.8.8 0 0 1-1.6 0v-.7h-.7a.8.8 0 0 1-.8-.8'
      />
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M0 3.8A3.8 3.8 0 0 1 3.8 0h10.4A3.8 3.8 0 0 1 18 3.8v10.4a3.8 3.8 0 0 1-3.8 3.8H3.8A3.8 3.8 0 0 1 0 14.2zm1.6 10.4a2.2 2.2 0 0 0 2.2 2.2h10.4a2.2 2.2 0 0 0 2.2-2.2V9.8H1.6zm14.8-6V3.8a2.2 2.2 0 0 0-2.2-2.2H3.8a2.2 2.2 0 0 0-2.2 2.2v4.4z'
        clipRule='evenodd'
      />
    </svg>
  );
};

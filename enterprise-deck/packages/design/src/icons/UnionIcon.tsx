import React from 'react';

export interface UnionIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const UnionIcon: React.FC<UnionIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M6.4 8.2a.8.8 0 1 1 0 1.6h-3a.8.8 0 1 1 0-1.6zM13.1 6.7a.8.8 0 0 1 .8.8v.7h.7a.8.8 0 1 1 0 1.6h-.7v.7a.8.8 0 0 1-1.6 0v-.7h-.7a.8.8 0 1 1 0-1.6h.7v-.7a.8.8 0 0 1 .8-.8'
      />
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M14.2 0A3.8 3.8 0 0 1 18 3.8v10.4a3.8 3.8 0 0 1-3.8 3.8H3.8A3.8 3.8 0 0 1 0 14.2V3.8A3.8 3.8 0 0 1 3.8 0zM3.8 1.6a2.2 2.2 0 0 0-2.2 2.2v10.4a2.2 2.2 0 0 0 2.2 2.2h4.4V1.6zm6 14.8h4.4a2.2 2.2 0 0 0 2.2-2.2V3.8a2.2 2.2 0 0 0-2.2-2.2H9.8z'
        clipRule='evenodd'
      />
    </svg>
  );
};

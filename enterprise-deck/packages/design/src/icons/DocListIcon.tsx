import React from 'react';

export interface DocListIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DocListIcon: React.FC<DocListIconProps> = ({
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

        d='M8.8 15.2a.8.8 0 1 1 0 1.6h-.5a.8.8 0 1 1 0-1.6zM15.7 15.2a.8.8 0 1 1 0 1.6h-4a.8.8 0 1 1 0-1.6zM8.8 11.2a.8.8 0 1 1 0 1.6h-.5a.8.8 0 1 1 0-1.6zM15.7 11.2a.8.8 0 1 1 0 1.6h-4a.8.8 0 1 1 0-1.6z'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M16.2 2A3.8 3.8 0 0 1 20 5.8v12.4a3.8 3.8 0 0 1-3.8 3.8H7.8A3.8 3.8 0 0 1 4 18.2V5.8A3.8 3.8 0 0 1 7.8 2zM7.8 3.6a2.2 2.2 0 0 0-2.2 2.2v12.4a2.2 2.2 0 0 0 2.2 2.2h8.4a2.2 2.2 0 0 0 2.2-2.2V5.8a2.2 2.2 0 0 0-2.2-2.2z'
        clipRule='evenodd'
      />
    </svg>
  );
};

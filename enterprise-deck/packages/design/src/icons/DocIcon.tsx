import React from 'react';

export interface DocIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DocIcon: React.FC<DocIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M12.5 13.2a.8.8 0 1 1 0 1.6h-3a.8.8 0 1 1 0-1.6zM14.5 9.2a.8.8 0 1 1 0 1.6h-5a.8.8 0 1 1 0-1.6z'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M16.2 2A3.8 3.8 0 0 1 20 5.8v12.4a3.8 3.8 0 0 1-3.8 3.8H7.8A3.8 3.8 0 0 1 4 18.2v-1.4h-.4a.8.8 0 1 1 0-1.6H4v-2.4h-.4a.8.8 0 1 1 0-1.6H4V8.8h-.4a.8.8 0 1 1 0-1.6H4V5.8A3.8 3.8 0 0 1 7.8 2zM7.8 3.6a2.2 2.2 0 0 0-2.2 2.2v1.4H6a.8.8 0 0 1 0 1.6H5.6v2.4H6a.8.8 0 0 1 0 1.6H5.6v2.4H6a.8.8 0 0 1 0 1.6H5.6v1.4a2.2 2.2 0 0 0 2.2 2.2h8.4a2.2 2.2 0 0 0 2.2-2.2V5.8a2.2 2.2 0 0 0-2.2-2.2z'
        clipRule='evenodd'
      />
    </svg>
  );
};

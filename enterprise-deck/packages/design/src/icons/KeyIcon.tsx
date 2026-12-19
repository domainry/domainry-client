import React from 'react';

export interface KeyIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const KeyIcon: React.FC<KeyIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M16.001 6.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M15.2 2A6.8 6.8 0 0 1 22 8.8l-.009.35a6.8 6.8 0 0 1-8.613 6.2l-.852.854a1.5 1.5 0 0 1-.826.421l-1.4.223a.25.25 0 0 0-.208.207l-.223 1.402a1.5 1.5 0 0 1-.42.826L8.37 20.361a1.5 1.5 0 0 1-1.06.439H4.2a1 1 0 0 1-1-1v-3.11c0-.397.158-.779.44-1.06l5.007-5.01a6.792 6.792 0 0 1-.24-1.517L8.4 8.8A6.8 6.8 0 0 1 15.2 2Zm0 1.6A5.2 5.2 0 0 0 10 8.8c0 .574.114 1.113.278 1.646.114.371.029.778-.246 1.053l-5.159 5.158a.25.25 0 0 0-.073.177v2.116c0 .138.112.25.25.25h2.115a.25.25 0 0 0 .177-.073l.895-.895a.25.25 0 0 0 .07-.137l.302-1.9a1 1 0 0 1 .83-.83l1.899-.302a.25.25 0 0 0 .137-.07l1.025-1.026a1.06 1.06 0 0 1 1.055-.25c.622.183 1.252.293 1.913.276a5.2 5.2 0 0 0 0-10.387L15.2 3.6Z'
        clipRule='evenodd'
      />
    </svg>
  );
};

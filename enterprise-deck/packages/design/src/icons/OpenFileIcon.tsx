import React from 'react';

export interface OpenFileIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const OpenFileIcon: React.FC<OpenFileIconProps> = ({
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
        d='M16.2 2A3.8 3.8 0 0 1 20 5.8v12.4a3.8 3.8 0 0 1-3.8 3.8H7.8A3.8 3.8 0 0 1 4 18.2V15a3.8 3.8 0 0 1 3.8-3.8h4.77l-1.635-1.635a.8.8 0 1 1 1.13-1.13l3 3a.8.8 0 0 1 0 1.13l-3 3a.8.8 0 1 1-1.13-1.13l1.634-1.635H7.8A2.2 2.2 0 0 0 5.6 15v3.2a2.2 2.2 0 0 0 2.2 2.2H16.2a2.2 2.2 0 0 0 2.2-2.2V5.8a2.2 2.2 0 0 0-2.2-2.2H7.8a2.2 2.2 0 0 0-2.2 2.2V8A.8.8 0 0 1 4 8V5.8A3.8 3.8 0 0 1 7.8 2z'
      />
    </svg>
  );
};

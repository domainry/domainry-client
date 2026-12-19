import React from 'react';

export interface SendNewIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SendNewIcon: React.FC<SendNewIconProps> = ({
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

        d='M13.1 3.2q.082 0 .159.016l.04.01a.8.8 0 0 1 .36.202l.008.009.006.004 4.1 4.2a.8.8 0 1 1-1.145 1.118L13.9 5.964V16.2A4.8 4.8 0 0 1 9.1 21H5.8a.8.8 0 0 1 0-1.6h3.3a3.2 3.2 0 0 0 3.2-3.2V5.897L9.46 8.673a.8.8 0 0 1-1.117-1.146l4.199-4.1a.8.8 0 0 1 .157-.118l.026-.015.047-.023.024-.011q.024-.01.049-.018l.025-.008.06-.015.012-.003.016-.003.062-.009A1 1 0 0 1 13.1 3.2'
      />
    </svg>
  );
};

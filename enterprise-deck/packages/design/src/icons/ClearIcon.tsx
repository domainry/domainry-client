import React from 'react';

export interface ClearIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ClearIcon: React.FC<ClearIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M12 2a2.8 2.8 0 0 1 2.8 2.8V9h2.4a2.8 2.8 0 0 1 2.8 2.8v1.946q0 .152.038.3l.891 3.454a2.8 2.8 0 0 1-2.71 3.5H5.78a2.8 2.8 0 0 1-2.711-3.5l.892-3.454q.038-.148.038-.3V11.8A2.8 2.8 0 0 1 6.8 9h2.4V4.8A2.8 2.8 0 0 1 12 2M4.62 17.9a1.2 1.2 0 0 0 1.16 1.5h1.928l.007-.057.5-2.5a.8.8 0 0 1 1.569.314L9.336 19.4h8.882A1.2 1.2 0 0 0 19.38 17.9l-.8-3.1H5.419zM12 3.6a1.2 1.2 0 0 0-1.2 1.2v4.5a1.3 1.3 0 0 1-1.3 1.3H6.8a1.2 1.2 0 0 0-1.2 1.2v1.4h12.8v-1.4a1.2 1.2 0 0 0-1.2-1.2h-2.7a1.3 1.3 0 0 1-1.3-1.3V4.8A1.2 1.2 0 0 0 12 3.6'
        clipRule='evenodd'
      />
    </svg>
  );
};

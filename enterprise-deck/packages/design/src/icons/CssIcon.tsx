import React from 'react';

export interface CssIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CssIcon: React.FC<CssIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M10.366 7.68h4.75l.638-3.74h2.31l-.637 3.74h2.737v2.2h-3.111l-.727 4.18h3.178v2.2h-3.552L15.315 20h-2.311l.639-3.74h-4.75L8.253 20H5.945l.638-3.74H3.845v-2.2h3.111l.727-4.18h-3.18v-2.2h3.554l.637-3.74h2.31zm-1.1 6.38h4.75l.726-4.18h-4.75z'
      />
    </svg>
  );
};

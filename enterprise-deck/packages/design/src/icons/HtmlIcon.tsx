import React from 'react';

export interface HtmlIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const HtmlIcon: React.FC<HtmlIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M9.849 6.849 4.697 12l5.152 5.151L8.15 18.85 1.303 12 8.15 5.151zM22.697 12l-6.848 6.849-1.698-1.698L19.303 12 14.15 6.849 15.85 5.15z'
      />
    </svg>
  );
};

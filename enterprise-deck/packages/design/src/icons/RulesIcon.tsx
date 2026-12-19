import React from 'react';

export interface RulesIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const RulesIcon: React.FC<RulesIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M15.2 2A3.8 3.8 0 0 1 19 5.8v12.4a3.8 3.8 0 0 1-3.8 3.8H8.8A3.8 3.8 0 0 1 5 18.2V5.8A3.8 3.8 0 0 1 8.8 2zM8.8 3.6a2.2 2.2 0 0 0-2.2 2.2V7h4.9a.8.8 0 0 1 0 1.6H6.6v2.6h2.9a.8.8 0 1 1 0 1.6H6.6v2.6h4.9a.8.8 0 1 1 0 1.6H6.6v1.2a2.2 2.2 0 0 0 2.2 2.2h6.4a2.2 2.2 0 0 0 2.2-2.2V5.8a2.2 2.2 0 0 0-2.2-2.2z'
        clipRule='evenodd'
      />
    </svg>
  );
};

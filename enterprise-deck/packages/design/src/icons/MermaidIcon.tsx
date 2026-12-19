import React from 'react';

export interface MermaidIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const MermaidIcon: React.FC<MermaidIconProps> = ({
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

        d='M6.757 4.334a.8.8 0 0 1 .887 1.332A2.42 2.42 0 0 0 6.592 7.34l-.38 2.705a3.4 3.4 0 0 1-.388 1.155H7.2a.8.8 0 0 1 0 1.6H5.824c.195.352.33.742.388 1.155l.38 2.705a2.42 2.42 0 0 0 1.052 1.674.8.8 0 0 1-.887 1.332 4.02 4.02 0 0 1-1.75-2.783l-.38-2.706A1.75 1.75 0 0 0 3.557 12.8H3a.8.8 0 1 1 0-1.6h.556a1.75 1.75 0 0 0 1.072-1.377l.38-2.706a4.02 4.02 0 0 1 1.749-2.783M20.2 18.2a.8.8 0 0 1 0 1.6H11a.8.8 0 1 1 0-1.6zM20.2 11.2a.8.8 0 0 1 0 1.6H11a.8.8 0 1 1 0-1.6zM20.2 4.2a.8.8 0 0 1 0 1.6H11a.8.8 0 1 1 0-1.6z'
      />
    </svg>
  );
};

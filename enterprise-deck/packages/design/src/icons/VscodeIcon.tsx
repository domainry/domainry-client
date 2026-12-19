import React from 'react';

export interface VscodeIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const VscodeIcon: React.FC<VscodeIconProps> = ({ size = 24, className = '', ...props }) => {
  const sizeProps =
    typeof size === 'number' ? { width: size, height: size } : { width: size, height: size };

  return (
    <svg
      className={className}
      {...sizeProps}
      xmlns='http://www.w3.org/2000/svg'
      fill='none'
      viewBox='0 0 14 14'
      {...props}
    >
      <path
        fill='currentColor'
        d='m10.054 1.143-5.11 4.699-2.857-2.153-1.18.687 2.815 2.587L.907 9.55l1.18.69 2.857-2.154 5.11 4.697 2.494-1.21v-9.22zm0 3.09v5.46l-3.622-2.73z'
      />
    </svg>
  );
};

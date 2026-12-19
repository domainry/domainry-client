import React from 'react';

export interface TollsIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TollsIcon: React.FC<TollsIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M14 13.7a.8.8 0 1 1 0 1.6h-4a.8.8 0 1 1 0-1.6z'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M14.287 2.525c.98-.995 2.676-.54 3.027.812l.559 2.152 2.003.991c1.252.62 1.354 2.375.165 3.125L18.305 10.7h.895a1.8 1.8 0 0 1 1.8 1.8v5.7a3.8 3.8 0 0 1-3.8 3.8H6.8A3.8 3.8 0 0 1 3 18.2v-5.7c0-.97.767-1.759 1.727-1.797l-1.44-5.377a1.8 1.8 0 0 1 1.272-2.204l3.864-1.035a1.8 1.8 0 0 1 2.204 1.272l.168.627 1.932.124zM4.8 12.3a.2.2 0 0 0-.2.2v5.7a2.2 2.2 0 0 0 2.2 2.2h10.4a2.2 2.2 0 0 0 2.2-2.2v-5.7a.2.2 0 0 0-.2-.2zm4.037-8.668L4.973 4.667a.2.2 0 0 0-.142.245l1.55 5.788h4.557L9.083 3.773a.2.2 0 0 0-.245-.141m6.929.106a.202.202 0 0 0-.337-.09l-2.075 2.107-.364-.025-1.759-.112 1.363 5.082h3.962l.128-.87.31-.194 2.194-1.384a.193.193 0 0 0-.023-.337l-2.33-1.154-.327-.162-.091-.354z'
        clipRule='evenodd'
      />
    </svg>
  );
};

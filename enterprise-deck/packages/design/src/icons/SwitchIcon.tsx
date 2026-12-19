import React from 'react';

export interface SwitchIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SwitchIcon: React.FC<SwitchIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M15.5 10.583a.5.5 0 0 0 .771.42l4.436-2.862c.187-.17.293-.4.293-.64a.87.87 0 0 0-.293-.642l-4.436-2.861a.5.5 0 0 0-.771.42v2.176h-12a.5.5 0 0 0-.5.5v.812a.5.5 0 0 0 .5.5h12zM7.729 20.002a.5.5 0 0 0 .771-.42v-2.176h12a.5.5 0 0 0 .5-.5v-.812a.5.5 0 0 0-.5-.5h-12v-2.176a.5.5 0 0 0-.771-.42l-4.436 2.86A.87.87 0 0 0 3 16.5c0 .24.106.471.293.641z'
      />
    </svg>
  );
};

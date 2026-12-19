import React from 'react';

export interface GlmIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const GlmIcon: React.FC<GlmIconProps> = ({ size = 24, className = '', ...props }) => {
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
      <g clipPath='url(#glm-clip0_942_45)'>
        <path
          fill='currentColor'

          d='M10 20.01H2l12-17h8zm11.5 0h-10l1.41-2c.22-.31.58-.5.97-.5h7.62zm-9-17L11.1 5c-.22.32-.58.5-.97.5H2.5V3h10z'
        />
      </g>
      <defs>
        <clipPath id='glm-clip0_942_45'>
          <path fill='currentColor' d='M0 0h24v24H0z' />
        </clipPath>
      </defs>
    </svg>
  );
};

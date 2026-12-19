import React from 'react';

export interface SkillsIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SkillsIcon: React.FC<SkillsIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M9.246 3c1.04 0 1.977.442 2.625 1.147A3.56 3.56 0 0 1 14.497 3h6.746a1 1 0 0 1 1 1v7.276a.4.4 0 0 1-.4.4h-1.038a.4.4 0 0 1-.4-.4V4.813h-5.908c-.943 0-1.707.754-1.707 1.683v11.439a3.57 3.57 0 0 1 1.707-.431h.65c.221 0 .4.179.4.4v1.012a.4.4 0 0 1-.4.4h-.65c-.804 0-1.479.55-1.66 1.288-.052.214-.226.396-.447.396h-1.038c-.22 0-.395-.182-.447-.396a1.7 1.7 0 0 0-1.66-1.287H2.5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM3.338 17.504h5.908c.618 0 1.2.156 1.706.43V6.497c0-.93-.764-1.683-1.706-1.683H3.338z'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'
        d='M22.5 20.6a.4.4 0 0 1-.4.4h-4.451a.4.4 0 0 1-.4-.4v-1.013a.4.4 0 0 1 .4-.4H22.1a.4.4 0 0 1 .4.4zM22.5 17.492a.4.4 0 0 1-.4.4h-4.451a.4.4 0 0 1-.4-.4V16.48c0-.22.179-.4.4-.4H22.1c.22 0 .4.18.4.4zM22.5 14.384a.4.4 0 0 1-.4.4h-4.451a.4.4 0 0 1-.4-.4v-1.013c0-.22.179-.4.4-.4H22.1c.22 0 .4.18.4.4z'
      />
    </svg>
  );
};

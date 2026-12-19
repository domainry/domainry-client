import React from 'react';

export interface PlayIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const PlayIcon: React.FC<PlayIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M5.6748 4.55981C5.67497 3.86119 6.41876 3.46001 6.9834 3.802L19.6221 11.4573C20.0255 11.7018 20.0257 12.2988 19.6221 12.5432L6.9834 20.1985C6.41869 20.5405 5.6748 20.1385 5.6748 19.4397V4.55981Z'
        stroke='currentColor'
        strokeWidth='1.75'
      />
    </svg>
  );
};

import React from 'react';

export interface AiFullIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const AiFullIcon: React.FC<AiFullIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M4.63 16.738A2.631 2.631 0 1 0 4.632 22a2.631 2.631 0 0 0 0-5.262m0 1.578a1.053 1.053 0 1 1 0 2.107 1.053 1.053 0 0 1 0-2.107'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'
        d='M11.213 2a.92.92 0 0 0-.906.752l-.968 5.12A1.84 1.84 0 0 1 7.87 9.34l-5.12.968a.923.923 0 0 0-.54 1.494.92.92 0 0 0 .54.317l5.12.968a1.845 1.845 0 0 1 1.468 1.469l.968 5.119a.922.922 0 0 0 1.81 0l.969-5.12a1.84 1.84 0 0 1 1.468-1.468l5.12-.968a.924.924 0 0 0 .752-.905.92.92 0 0 0-.752-.906l-5.12-.968a1.845 1.845 0 0 1-1.468-1.468l-.968-5.12A.92.92 0 0 0 11.213 2M19.369 2.001a.79.79 0 0 0-.79.789v1.053h-1.052a.789.789 0 1 0 0 1.578h1.053v1.054a.79.79 0 0 0 1.578 0V5.42h1.054a.79.79 0 0 0 0-1.578h-1.054V2.79a.79.79 0 0 0-.79-.789'
      />
    </svg>
  );
};

import React from 'react';

export interface SlackIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SlackIcon: React.FC<SlackIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M6.544 14.688c0 1.209-.921 2.19-2.057 2.19s-2.057-.981-2.057-2.19.921-2.19 2.057-2.19h2.057zm1.028 0c0-1.21.921-2.19 2.058-2.19 1.135 0 2.057.98 2.057 2.19v5.475c0 1.21-.922 2.19-2.057 2.19-1.137 0-2.058-.98-2.058-2.19zM9.629 5.927c-1.136 0-2.057-.98-2.057-2.19s.921-2.19 2.057-2.19 2.058.98 2.058 2.19v2.19zm0 1.095c1.136 0 2.058.981 2.058 2.19s-.922 2.19-2.058 2.19H4.487c-1.136 0-2.057-.98-2.057-2.19s.921-2.19 2.057-2.19zM17.86 9.212c0-1.209.92-2.19 2.057-2.19 1.135 0 2.057.981 2.057 2.19s-.922 2.19-2.057 2.19H17.86zm-1.029 0c0 1.21-.92 2.19-2.057 2.19-1.136 0-2.057-.98-2.057-2.19V3.737c0-1.21.921-2.19 2.057-2.19s2.057.98 2.057 2.19zM14.775 17.974c1.135 0 2.056.98 2.056 2.19s-.92 2.19-2.056 2.19-2.058-.98-2.058-2.19v-2.19zm0-1.096c-1.137 0-2.058-.98-2.058-2.19s.921-2.19 2.058-2.19h5.141c1.136 0 2.057.982 2.057 2.19 0 1.21-.92 2.19-2.057 2.19z'
      />
    </svg>
  );
};

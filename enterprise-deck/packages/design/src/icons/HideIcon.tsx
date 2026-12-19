import React from 'react';

export interface HideIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const HideIcon: React.FC<HideIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M3.635 3.835a.8.8 0 0 1 1.13 0l15.401 15.4a.801.801 0 0 1-1.132 1.131l-1.625-1.625A12.04 12.04 0 0 1 12 20.001c-3.476 0-6.21-1.4-8.07-3.063-.929-.83-1.649-1.733-2.14-2.576C1.31 13.543 1 12.7 1 12c0-.876.488-2.003 1.245-3.067A11.7 11.7 0 0 1 4.93 6.26L3.635 4.966a.8.8 0 0 1 0-1.131M6.078 7.41a10.1 10.1 0 0 0-2.53 2.45c-.685.965-.948 1.757-.948 2.14 0 .288.152.84.57 1.555.404.692 1.016 1.466 1.825 2.19A10.4 10.4 0 0 0 12 18.4c1.59 0 2.996-.336 4.206-.862L14.3 15.631a4.3 4.3 0 0 1-5.932-5.932zm3.468 3.467A2.7 2.7 0 0 0 12 14.7c.4 0 .78-.09 1.121-.247z'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'

        d='M12 4c3.476 0 6.21 1.4 8.07 3.063.929.83 1.649 1.732 2.14 2.575.48.819.79 1.662.79 2.362 0 .648-.266 1.414-.676 2.162-.421.769-1.037 1.596-1.829 2.377a.8.8 0 0 1-1.123-1.14c.69-.679 1.207-1.382 1.549-2.005.352-.643.478-1.132.478-1.394 0-.288-.152-.84-.57-1.556-.405-.692-1.016-1.466-1.825-2.19A10.4 10.4 0 0 0 12 5.6c-.961 0-1.854.123-2.676.335a.8.8 0 0 1-.4-1.55C9.875 4.14 10.903 4 12 4'
      />
      <path
        fill='currentColor'

        d='M12.613 7.743a4.3 4.3 0 0 1 3.644 3.644.8.8 0 0 1-1.584.226 2.7 2.7 0 0 0-2.286-2.286.8.8 0 0 1 .226-1.584'
      />
    </svg>
  );
};

import React from 'react';

export interface SidebarPluginIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SidebarPluginIcon: React.FC<SidebarPluginIconProps> = ({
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
      viewBox='0 0 16 16'
      {...props}
    >
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M5.752 8.974c.704 0 1.275.57 1.275 1.274v2.478c0 .658-.5 1.2-1.141 1.266L5.745 14H3.282l-.142-.008a1.27 1.27 0 0 1-1.117-1.025l-.016-.111L2 12.718v-2.47c0-.704.57-1.274 1.274-1.274zm-2.478.955a.32.32 0 0 0-.318.319v2.478c0 .176.142.318.318.318h2.478a.32.32 0 0 0 .319-.318v-2.478a.32.32 0 0 0-.319-.319zM12.478 8.974c.704 0 1.274.57 1.274 1.274v2.478c0 .658-.5 1.2-1.14 1.266L12.47 14h-2.463l-.142-.008a1.27 1.27 0 0 1-1.117-1.025l-.016-.111-.007-.138v-2.47c0-.704.57-1.274 1.274-1.274zM10 9.929a.32.32 0 0 0-.319.319v2.478c0 .176.143.318.32.318h2.477a.32.32 0 0 0 .319-.318v-2.478a.32.32 0 0 0-.319-.319zM11.24 2a2.76 2.76 0 1 1 0 5.521 2.76 2.76 0 0 1 0-5.521m0 .92a1.841 1.841 0 1 0 0 3.683 1.841 1.841 0 0 0 0-3.683M5.752 2.248c.704 0 1.275.57 1.275 1.274V6c0 .658-.5 1.2-1.141 1.266l-.141.008H3.282l-.142-.008a1.274 1.274 0 0 1-1.133-1.133L2 5.993V3.521c0-.704.57-1.274 1.274-1.274zm-2.478.955a.32.32 0 0 0-.318.319V6c0 .176.142.319.318.319h2.478a.32.32 0 0 0 .319-.32V3.523a.32.32 0 0 0-.319-.319z'
        clipRule='evenodd'
      />
    </svg>
  );
};

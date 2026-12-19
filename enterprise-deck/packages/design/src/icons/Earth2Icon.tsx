import React from 'react';

export interface Earth2IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Earth2Icon: React.FC<Earth2IconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M12 2a.8.8 0 0 1 0 1.6l-.08.004c-.19.025-.437.143-.733.462-.34.367-.682.943-.987 1.72-.54 1.381-.91 3.274-.985 5.414H21q.05 0 .1.006A.8.8 0 0 1 22 12c0 5.523-4.477 10-10 10S2 17.523 2 12 6.477 2 12 2M9.215 12.8c.075 2.14.445 4.033.985 5.414.305.777.647 1.353.987 1.72.338.365.614.465.813.465.2 0 .476-.1.815-.465.339-.367.682-.943.986-1.72.54-1.381.91-3.274.984-5.414zm-5.577 0a8.4 8.4 0 0 0 5.603 7.134 9 9 0 0 1-.531-1.137C8.085 17.2 7.69 15.102 7.614 12.8zm12.748 0c-.075 2.302-.47 4.4-1.095 5.997a9 9 0 0 1-.533 1.137A8.4 8.4 0 0 0 20.36 12.8zM9.243 4.064A8.41 8.41 0 0 0 3.638 11.2h3.976c.075-2.302.471-4.4 1.096-5.997q.24-.612.533-1.139'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M18.1 1.6a2.3 2.3 0 0 1 2.3 2.3v.482A2.3 2.3 0 0 1 21.8 6.5v1.4a2.3 2.3 0 0 1-2.299 2.3h-3.6a2.3 2.3 0 0 1-2.3-2.3V6.5A2.3 2.3 0 0 1 15 4.383V3.9a2.3 2.3 0 0 1 2.3-2.3zm-2.2 4.2a.7.7 0 0 0-.7.7v1.4a.7.7 0 0 0 .7.7h3.601a.7.7 0 0 0 .7-.7V6.5a.7.7 0 0 0-.7-.7zm1.4-2.6a.7.7 0 0 0-.7.7v.3h2.2v-.3a.7.7 0 0 0-.7-.7z'
        clipRule='evenodd'
      />
    </svg>
  );
};

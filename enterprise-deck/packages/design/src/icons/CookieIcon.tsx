import React from 'react';

export interface CookieIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CookieIcon: React.FC<CookieIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M11 14.8a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4M15 13.8a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4M8 11.8a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4M12 10.8a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4M9 7.8a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4'
      />
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M12.004 2a.8.8 0 0 1 .799.839L12.8 3a3.2 3.2 0 0 0 4.003 3.099.8.8 0 0 1 1 .8L17.8 7a3.2 3.2 0 0 0 3.2 3.2c.03 0 .055-.002.115-.004a.8.8 0 0 1 .824.714c.038.354.061.718.061 1.09l-.013.515C21.72 17.798 17.35 22 12 22s-9.72-4.202-9.987-9.485L2 12C2 6.477 6.477 2 12 2zm-.762 1.635A8.4 8.4 0 0 0 12 20.4l.433-.01A8.4 8.4 0 0 0 20.4 12q-.002-.12-.007-.24a4.8 4.8 0 0 1-4.127-3.969 4.8 4.8 0 0 1-5.023-4.156'
        clipRule='evenodd'
      />
    </svg>
  );
};

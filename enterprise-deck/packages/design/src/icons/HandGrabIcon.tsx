import React from 'react';

export interface HandGrabIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const HandGrabIcon: React.FC<HandGrabIconProps> = ({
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
      viewBox='0 0 24 24'
      {...props}
    >
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M12.001 3c1.024 0 1.914.571 2.371 1.411a2.7 2.7 0 0 1 4.128 2.29v.083A2.55 2.55 0 0 1 22 9.15v3.878l-.002.028A8.536 8.536 0 0 1 13.482 21h-2.964a8.536 8.536 0 0 1-8.516-7.944L2 13.028V11.75a2.55 2.55 0 0 1 3.5-2.365V6.7A2.7 2.7 0 0 1 8.2 4c.524 0 1.012.153 1.426.411A2.7 2.7 0 0 1 12.001 3m0 1.6c-.607 0-1.1.493-1.1 1.1v1.7a.8.8 0 0 1-.235.566.797.797 0 0 1-1.136-.005.8.8 0 0 1-.23-.562V6.7a1.1 1.1 0 0 0-2.2 0V12a.8.8 0 1 1-1.6 0v-.25a.95.95 0 0 0-1.9 0v1.215a6.937 6.937 0 0 0 6.918 6.435h2.964c3.641 0 6.66-2.815 6.918-6.445V9.15a.95.95 0 0 0-1.9 0v.45a.796.796 0 0 1-.883.796.8.8 0 0 1-.58-.35.8.8 0 0 1-.138-.445v-.45l.001-.02V6.7a1.101 1.101 0 0 0-2.2 0V7.8a.8.8 0 0 1-1.6 0V5.7c0-.607-.492-1.1-1.099-1.1'
        clipRule='evenodd'
      />
    </svg>
  );
};

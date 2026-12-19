import React from 'react';

export interface LightModeIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const LightModeIcon: React.FC<LightModeIconProps> = ({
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

        d='M12 18.7a.8.8 0 0 1 .8.8V22a.8.8 0 1 1-1.6 0v-2.5a.8.8 0 0 1 .8-.8Zm-5.87-1.963a.8.8 0 0 1 1.133 1.132l-1.769 1.768a.8.8 0 1 1-1.13-1.131l1.767-1.769Zm10.607 0a.8.8 0 0 1 1.132 0l1.768 1.769a.8.8 0 1 1-1.131 1.13l-1.769-1.767a.8.8 0 0 1 0-1.132Z'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M12 7.2a4.8 4.8 0 1 1 0 9.6 4.8 4.8 0 0 1 0-9.6Zm0 1.6a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4Z'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'

        d='M4.5 11.2a.8.8 0 1 1 0 1.6H2a.8.8 0 1 1 0-1.6h2.5Zm17.5 0a.8.8 0 1 1 0 1.6h-2.5a.8.8 0 1 1 0-1.6H22ZM4.363 4.363a.8.8 0 0 1 1.131 0l1.769 1.768A.8.8 0 1 1 6.13 7.26L4.363 5.495a.8.8 0 0 1 0-1.13Zm14.143 0a.8.8 0 1 1 1.13 1.131L17.87 7.263a.8.8 0 0 1-1.132-1.132l1.769-1.768ZM12 1.2a.8.8 0 0 1 .8.8v2.5a.8.8 0 1 1-1.6 0V2a.8.8 0 0 1 .8-.8Z'
      />
    </svg>
  );
};

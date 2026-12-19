import React from 'react';

export interface TerminalCompleteFillingIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TerminalCompleteFillingIcon: React.FC<TerminalCompleteFillingIconProps> = ({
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
        d='M12 2c5.523 0 10 4.477 10 10s-4.477 10-10 10S2 17.523 2 12 6.477 2 12 2m4.745 6.614a.8.8 0 0 0-1.13.041l-4.847 5.212a.2.2 0 0 1-.293 0l-1.688-1.82a.8.8 0 0 0-1.174 1.088l1.689 1.82a1.8 1.8 0 0 0 2.638.001l4.846-5.21a.8.8 0 0 0-.04-1.132'
        clipRule='evenodd'
      />
    </svg>
  );
};

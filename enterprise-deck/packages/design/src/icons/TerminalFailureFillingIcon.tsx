import React from 'react';

export interface TerminalFailureFillingIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TerminalFailureFillingIcon: React.FC<TerminalFailureFillingIconProps> = ({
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
        d='M12 2c5.523 0 10 4.477 10 10s-4.477 10-10 10S2 17.523 2 12 6.477 2 12 2m3.364 6.633a.8.8 0 0 0-1.13 0l-2.237 2.235L9.77 8.64a.8.8 0 0 0-1.131 1.13L10.866 12l-2.23 2.23a.8.8 0 0 0 1.132 1.131l2.23-2.23 2.236 2.237a.8.8 0 0 0 1.131-1.13l-2.237-2.238 2.236-2.235a.8.8 0 0 0 0-1.131'
        clipRule='evenodd'
      />
    </svg>
  );
};

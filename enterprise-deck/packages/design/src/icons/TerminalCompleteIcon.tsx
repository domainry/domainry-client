import React from 'react';

export interface TerminalCompleteIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TerminalCompleteIcon: React.FC<TerminalCompleteIconProps> = ({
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

        d='M15.614 8.655a.8.8 0 0 1 1.172 1.09l-4.847 5.211a1.8 1.8 0 0 1-2.637-.002l-1.689-1.82a.8.8 0 0 1 1.174-1.087l1.688 1.82a.2.2 0 0 0 .293 0z'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M12.001 2c5.523 0 10 4.477 10 10s-4.477 10-10 10-10-4.477-10-10 4.477-10 10-10m0 1.6a8.4 8.4 0 1 0 0 16.801 8.4 8.4 0 0 0 0-16.801'
        clipRule='evenodd'
      />
    </svg>
  );
};

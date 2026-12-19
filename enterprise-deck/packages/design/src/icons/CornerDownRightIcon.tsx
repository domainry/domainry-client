import React from 'react';

export interface CornerDownRightIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CornerDownRightIcon: React.FC<CornerDownRightIconProps> = ({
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

        d='M3.8 5.001a.8.8 0 0 1 .8.8v3.3a3.2 3.2 0 0 0 3.2 3.2h10.302l-2.775-2.842a.8.8 0 0 1 1.146-1.117l4.1 4.199a1 1 0 0 1 .084.104l.01.015.023.038.015.026.024.047.01.024q.01.024.018.049l.008.025a.8.8 0 0 1-.195.79l-.008.008-.003.006-4.2 4.1a.8.8 0 1 1-1.118-1.145l2.795-2.728H7.8A4.8 4.8 0 0 1 3 9.1V5.8a.8.8 0 0 1 .8-.799'
      />
    </svg>
  );
};

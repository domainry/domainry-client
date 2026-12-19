import React from 'react';

export interface HintiFilling2IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const HintiFilling2Icon: React.FC<HintiFilling2IconProps> = ({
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
        d='M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10m.001-12.1a.95.95 0 1 1 0-1.9.95.95 0 0 1 0 1.9M12 15.8a.8.8 0 0 1-.8-.8v-3a.8.8 0 1 1 1.6 0v3a.8.8 0 0 1-.8.8'
        clipRule='evenodd'
      />
    </svg>
  );
};

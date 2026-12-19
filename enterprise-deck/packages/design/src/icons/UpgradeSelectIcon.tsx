import React from 'react';

export interface UpgradeSelectIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const UpgradeSelectIcon: React.FC<UpgradeSelectIconProps> = ({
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
        d='M5 4.75A1.25 1.25 0 0 0 3.75 6v13A1.25 1.25 0 0 0 5 20.25h13A1.25 1.25 0 0 0 19.25 19v-4a.75.75 0 0 1 1.5 0v4A2.75 2.75 0 0 1 18 21.75H5A2.75 2.75 0 0 1 2.25 19V6A2.75 2.75 0 0 1 5 3.25h10a.75.75 0 0 1 0 1.5zm15.53 2.78-9 9a.75.75 0 0 1-1.06 0l-4-4a.75.75 0 1 1 1.06-1.06L11 14.94l8.47-8.47a.75.75 0 1 1 1.06 1.06'
        clipRule='evenodd'
      />
    </svg>
  );
};

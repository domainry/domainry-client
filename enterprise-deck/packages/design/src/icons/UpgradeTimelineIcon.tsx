import React from 'react';

export interface UpgradeTimelineIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const UpgradeTimelineIcon: React.FC<UpgradeTimelineIconProps> = ({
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
        d='M12 2.25a9.75 9.75 0 1 0 0 19.5 9.75 9.75 0 0 0 0-19.5M.75 12C.75 5.787 5.787.75 12 .75S23.25 5.787 23.25 12 18.213 23.25 12 23.25.75 18.213.75 12m12-5.25a.75.75 0 0 0-1.5 0v5.25c0 .284.16.544.414.671l4.5 2.25a.75.75 0 0 0 .672-1.342l-4.086-2.043z'
        clipRule='evenodd'
      />
    </svg>
  );
};

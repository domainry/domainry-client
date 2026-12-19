import React from 'react';

export interface UpgradePublishIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const UpgradePublishIcon: React.FC<UpgradePublishIconProps> = ({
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
      viewBox='0 0 12 12'
      {...props}
    >
      <path
        fill='currentColor'
        d='M9.51938 1.04154C10.4038 0.766716 11.2337 1.5966 10.9588 2.48099L8.57016 10.168C8.27157 11.1288 6.97021 11.27 6.4725 10.3955L4.70688 7.29349L1.60483 5.52787C0.730367 5.03017 0.87152 3.72879 1.83237 3.43021L9.51938 1.04154ZM5.49838 7.06693L7.16781 10C7.31934 10.2659 7.71505 10.2229 7.806 9.9307L10.1366 2.42875L5.49838 7.06693ZM2.06967 4.19388C1.77724 4.28476 1.7342 4.68108 2.00033 4.83255L4.93295 6.50101L9.57162 1.86234L2.06967 4.19388Z'
      />
    </svg>
  );
};

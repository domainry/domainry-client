import React from 'react';

export interface UpgradeCloudIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const UpgradeCloudIcon: React.FC<UpgradeCloudIconProps> = ({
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
        d='M0.699219 5.8999C0.699285 3.63554 2.53504 1.80029 4.79932 1.80029C6.4976 1.80038 7.95181 2.83315 8.57422 4.30322C10.0899 4.36889 11.2988 5.61793 11.2988 7.1499L11.2954 7.29639C11.2192 8.80234 9.97362 10 8.44873 10H8.44824L4.6084 9.99512H4.59863L4.58887 9.99463C2.48987 9.88833 0.807269 8.20407 0.704102 6.10449L0.699219 5.8999ZM1.49902 5.8999C1.49902 7.66322 2.8823 9.10374 4.62256 9.19531L8.44873 9.19971C9.58091 9.19971 10.499 8.28209 10.499 7.1499C10.499 6.01785 9.58096 5.1001 8.44873 5.1001H8.01318L7.92041 4.83008C7.48949 3.57283 6.32219 2.6589 4.93408 2.60303L4.79932 2.6001C2.97676 2.6001 1.49908 4.07747 1.49902 5.8999Z'
      />
    </svg>
  );
};

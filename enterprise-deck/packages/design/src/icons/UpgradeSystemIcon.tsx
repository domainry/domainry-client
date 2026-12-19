import React from 'react';

export interface UpgradeSystemIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const UpgradeSystemIcon: React.FC<UpgradeSystemIconProps> = ({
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
        d='M3 9.7002C2.77909 9.7002 2.6001 9.87918 2.6001 10.1001C2.60015 10.321 2.77912 10.5 3 10.5H9C9.22088 10.5 9.39985 10.321 9.3999 10.1001C9.3999 9.87918 9.22091 9.7002 9 9.7002H3Z'
      />
      <path
        fill='currentColor'
        fillRule='evenodd'
        clipRule='evenodd'
        d='M2.8999 1.5C1.85064 1.50005 1.00005 2.35064 1 3.3999V7C1.00005 8.04927 1.85064 8.89985 2.8999 8.8999H9.1001C10.1494 8.8999 11 8.0493 11 7V3.3999C11 2.3506 10.1494 1.5 9.1001 1.5H2.8999ZM9.1001 2.2998C9.70758 2.2998 10.2001 2.79243 10.2002 3.3999V7C10.2001 7.60747 9.70758 8.1001 9.1001 8.1001H2.8999C2.29246 8.10005 1.79985 7.60744 1.7998 7V3.3999C1.79985 2.79246 2.29246 2.29986 2.8999 2.2998H9.1001Z'
      />
    </svg>
  );
};

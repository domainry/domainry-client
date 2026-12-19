import React from 'react';

export interface MergeIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const MergeIcon: React.FC<MergeIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M11.7194 1.14177C11.7975 1.06366 11.9245 1.06366 12.0026 1.14177L16.5807 5.71989C16.6588 5.798 16.6588 5.92499 16.5807 6.0031L15.6266 6.9572C15.5485 7.0353 15.4215 7.0353 15.3434 6.9572L12.8747 4.48845V12.0353C12.8747 12.0905 12.898 12.143 12.9381 12.1808L20.9538 19.7258C21.0342 19.8014 21.0382 19.9285 20.9626 20.009L20.0368 20.9914C19.961 21.0714 19.8349 21.0748 19.7546 20.9992L11.1881 12.9367C11.148 12.8989 11.1247 12.8463 11.1247 12.7912V4.21111L8.37857 6.9572C8.30047 7.0353 8.17348 7.0353 8.09537 6.9572L7.14127 6.0031C7.06316 5.92499 7.06316 5.798 7.14127 5.71989L11.7194 1.14177ZM9.25748 13.9884C9.33878 13.9162 9.46279 13.9224 9.53678 14.0021L10.4567 14.9914C10.533 15.0735 10.5268 15.203 10.443 15.2775L4.14615 20.8703C4.06489 20.9424 3.94084 20.9362 3.86686 20.8566L2.94791 19.8664C2.87158 19.7842 2.87771 19.6557 2.96158 19.5812L9.25748 13.9884Z'
      />
    </svg>
  );
};

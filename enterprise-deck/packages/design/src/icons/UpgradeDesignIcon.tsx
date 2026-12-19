import React from 'react';

export interface UpgradeDesignIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const UpgradeDesignIcon: React.FC<UpgradeDesignIconProps> = ({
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
        d='M12 2.25c5.385 0 9.75 3.973 9.75 8.875 0 2.948-1.656 5.166-4.41 5.166h-1.27c-.525 0-.876.33-.876.766 0 .266.075.461.316.759.554.686.767 1.211.767 1.846 0 1.44-1.213 2.088-2.78 2.088H12c-5.385 0-9.75-4.365-9.75-9.75S6.615 2.25 12 2.25m0 1.5A8.25 8.25 0 0 0 12 20.25h1.497c.92 0 1.28-.193 1.28-.588 0-.249-.097-.488-.433-.905-.44-.544-.65-1.088-.65-1.7 0-1.297 1.04-2.266 2.376-2.266h1.27c1.768 0 2.91-1.529 2.91-3.666C20.25 7.08 16.6 3.75 12 3.75'
      />
      <path
        fill='currentColor'
        d='M7.375 10.25a1.625 1.625 0 1 1 0-3.25 1.625 1.625 0 0 1 0 3.25m4.5-2.5a1.625 1.625 0 1 1 0-3.25 1.625 1.625 0 0 1 0 3.25m-5 7.125a1.625 1.625 0 1 1 0-3.25 1.625 1.625 0 0 1 0 3.25m5.25-1.25a1.625 1.625 0 1 1 0-3.25 1.625 1.625 0 0 1 0 3.25'
      />
    </svg>
  );
};

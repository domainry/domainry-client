import React from 'react';

export interface DownloadPlanWindowIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DownloadPlanWindowIcon: React.FC<DownloadPlanWindowIconProps> = ({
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

        d='M20.2 15.2a.8.8 0 0 1 .8.8v1.2a3.8 3.8 0 0 1-3.8 3.8H6.8A3.8 3.8 0 0 1 3 17.2V16a.8.8 0 0 1 1.6 0v1.2a2.2 2.2 0 0 0 2.2 2.2h10.4a2.2 2.2 0 0 0 2.2-2.2V16a.8.8 0 0 1 .8-.8'
      />
      <path
        fill='currentColor'

        d='M12 3a.8.8 0 0 1 .8.8v9.27l3.635-3.635a.8.8 0 1 1 1.13 1.13l-5 5a.8.8 0 0 1-1.07.055l-.06-.055-5-5a.8.8 0 1 1 1.13-1.13l3.635 3.634V3.8A.8.8 0 0 1 12 3'
      />
    </svg>
  );
};

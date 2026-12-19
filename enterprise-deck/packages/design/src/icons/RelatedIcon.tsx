import React from 'react';

export interface RelatedIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const RelatedIcon: React.FC<RelatedIconProps> = ({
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
        d='M18 2.5a3.8 3.8 0 0 1 .77 7.52 9.794 9.794 0 0 1-9.05 9.05 3.8 3.8 0 1 1-4.52-4.485V3.3a.8.8 0 1 1 1.6 0v11.287a3.8 3.8 0 0 1 2.907 2.88 8.2 8.2 0 0 0 7.46-7.46A3.8 3.8 0 0 1 18 2.5M6 16.1a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4m12-12a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4'
        clipRule='evenodd'
      />
    </svg>
  );
};

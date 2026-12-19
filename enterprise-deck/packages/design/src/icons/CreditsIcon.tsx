import React from 'react';

export interface CreditsIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CreditsIcon: React.FC<CreditsIconProps> = ({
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

        d='M5 13a.8.8 0 0 1 .8.8v6.4a.8.8 0 0 1-1.6 0v-6.4A.8.8 0 0 1 5 13M12 3a.8.8 0 0 1 .8.8v16.4a.8.8 0 0 1-1.6 0V3.8A.8.8 0 0 1 12 3M19 9a.8.8 0 0 1 .8.8v10.4a.8.8 0 0 1-1.6 0V9.8A.8.8 0 0 1 19 9'
      />
    </svg>
  );
};

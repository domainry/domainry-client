import React from 'react';

export interface JumpArrowIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const JumpArrowIcon: React.FC<JumpArrowIconProps> = ({
  size = 8,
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

        d='M7.87135 3.16851H4.08582C3.94774 3.16851 3.83582 3.05658 3.83582 2.91851V2.41862C3.83582 2.28055 3.94774 2.16862 4.08582 2.16862L9.0784 2.16862C9.21101 2.16862 9.33819 2.22124 9.43196 2.31501C9.52572 2.40878 9.57835 2.53596 9.57835 2.66857L9.57835 7.66115C9.57835 7.79922 9.46642 7.91115 9.32835 7.91115L8.82846 7.91115C8.69038 7.91115 8.57846 7.79922 8.57846 7.66115L8.57846 3.87562L2.59833 9.85575C2.50069 9.95338 2.3424 9.95338 2.24477 9.85575L1.89122 9.5022C1.79359 9.40457 1.79359 9.24627 1.89122 9.14864L7.87135 3.16851Z'
      />
    </svg>
  );
};

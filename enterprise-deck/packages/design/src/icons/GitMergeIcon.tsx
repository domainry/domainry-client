import React from 'react';

export interface GitMergeIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const GitMergeIcon: React.FC<GitMergeIconProps> = ({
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
        d='M6 2.125C8.1401 2.125 9.875 3.8599 9.875 6C9.875 7.82582 8.61192 9.35536 6.91211 9.76562C7.08946 11.6395 7.9127 13.4029 9.25488 14.7451C10.5968 16.087 12.3599 16.9094 14.2334 17.0869C14.6439 15.3875 16.1744 14.125 18 14.125C20.1401 14.125 21.875 15.8599 21.875 18C21.875 20.1401 20.1401 21.875 18 21.875C16.1487 21.875 14.6019 20.5765 14.2178 18.8408C11.8852 18.6555 9.68418 17.649 8.01758 15.9824C7.59228 15.5571 7.21193 15.0956 6.875 14.6074V21.375C6.875 21.6511 6.65114 21.875 6.375 21.875H5.625C5.34886 21.875 5.125 21.6511 5.125 21.375V9.77441C3.40648 9.37762 2.125 7.83909 2.125 6C2.125 3.8599 3.8599 2.125 6 2.125ZM18 15.875C16.8264 15.875 15.875 16.8264 15.875 18C15.875 19.1736 16.8264 20.125 18 20.125C19.1736 20.125 20.125 19.1736 20.125 18C20.125 16.8264 19.1736 15.875 18 15.875ZM6 3.875C4.8264 3.875 3.875 4.8264 3.875 6C3.875 7.1736 4.8264 8.125 6 8.125C7.1736 8.125 8.125 7.1736 8.125 6C8.125 4.8264 7.1736 3.875 6 3.875Z'
        clipRule='evenodd'
      />
    </svg>
  );
};

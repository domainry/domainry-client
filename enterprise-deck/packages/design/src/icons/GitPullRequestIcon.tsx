import React from 'react';

export interface GitPullRequestIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const GitPullRequestIcon: React.FC<GitPullRequestIconProps> = ({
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
        d='M6 2.125C8.1401 2.125 9.875 3.8599 9.875 6C9.875 7.83909 8.59352 9.37762 6.875 9.77441V21.375C6.875 21.6511 6.65114 21.875 6.375 21.875H5.625C5.34886 21.875 5.125 21.6511 5.125 21.375V9.77441C3.40648 9.37762 2.125 7.83909 2.125 6C2.125 3.8599 3.8599 2.125 6 2.125ZM6 3.875C4.82639 3.875 3.875 4.82639 3.875 6C3.875 7.1736 4.82639 8.125 6 8.125C7.1736 8.125 8.125 7.1736 8.125 6C8.125 4.82639 7.1736 3.875 6 3.875Z'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M16 5.125C16.7625 5.125 17.494 5.42763 18.0332 5.9668C18.5724 6.50596 18.875 7.2375 18.875 8V14.2256C20.5935 14.6224 21.875 16.1609 21.875 18C21.875 20.1401 20.1401 21.875 18 21.875C15.8599 21.875 14.125 20.1401 14.125 18C14.125 16.1609 15.4065 14.6224 17.125 14.2256V8C17.125 7.70163 17.0069 7.41508 16.7959 7.2041C16.6113 7.01954 16.3688 6.90646 16.1113 6.88086L16 6.875H13.5C13.2239 6.875 13 6.65114 13 6.375V5.625C13 5.34886 13.2239 5.125 13.5 5.125H16ZM18 15.875C16.8264 15.875 15.875 16.8264 15.875 18C15.875 19.1736 16.8264 20.125 18 20.125C19.1736 20.125 20.125 19.1736 20.125 18C20.125 16.8264 19.1736 15.875 18 15.875Z'
        clipRule='evenodd'
      />
    </svg>
  );
};

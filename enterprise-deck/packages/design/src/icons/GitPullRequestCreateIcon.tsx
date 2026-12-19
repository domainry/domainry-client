import React from 'react';

export interface GitPullRequestCreateIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const GitPullRequestCreateIcon: React.FC<GitPullRequestCreateIconProps> = ({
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
        d='M6 2.125C8.1401 2.125 9.875 3.8599 9.875 6C9.875 7.83909 8.59352 9.37762 6.875 9.77441V21.5C6.875 21.7761 6.65114 22 6.375 22H5.625C5.34886 22 5.125 21.7761 5.125 21.5V9.77441C3.40648 9.37762 2.125 7.83909 2.125 6C2.125 3.8599 3.8599 2.125 6 2.125ZM6 3.875C4.8264 3.875 3.875 4.8264 3.875 6C3.875 7.1736 4.8264 8.125 6 8.125C7.1736 8.125 8.125 7.1736 8.125 6C8.125 4.8264 7.1736 3.875 6 3.875Z'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'
        d='M18.375 14.125C18.6511 14.125 18.875 14.3489 18.875 14.625V17.125H21.375C21.6511 17.125 21.875 17.3489 21.875 17.625V18.375C21.875 18.6511 21.6511 18.875 21.375 18.875H18.875V21.375C18.875 21.6511 18.6511 21.875 18.375 21.875H17.625C17.3489 21.875 17.125 21.6511 17.125 21.375V18.875H14.625C14.3489 18.875 14.125 18.6511 14.125 18.375V17.625C14.125 17.3489 14.3489 17.125 14.625 17.125H17.125V14.625C17.125 14.3489 17.3489 14.125 17.625 14.125H18.375Z'
      />
      <path
        fill='currentColor'
        d='M16 5.125C16.7625 5.125 17.494 5.42763 18.0332 5.9668C18.5724 6.50596 18.875 7.2375 18.875 8V10.5C18.875 10.7761 18.6511 11 18.375 11H17.625C17.3489 11 17.125 10.7761 17.125 10.5V8C17.125 7.70163 17.0069 7.41508 16.7959 7.2041C16.6113 7.01954 16.3688 6.90646 16.1113 6.88086L16 6.875H13.5C13.2239 6.875 13 6.65114 13 6.375V5.625C13 5.34886 13.2239 5.125 13.5 5.125H16Z'
      />
    </svg>
  );
};

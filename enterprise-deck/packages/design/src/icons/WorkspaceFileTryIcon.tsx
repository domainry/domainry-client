import React from 'react';

export interface WorkspaceFileTryIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const WorkspaceFileTryIcon: React.FC<WorkspaceFileTryIconProps> = ({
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
      viewBox='1.5 1.5 21 21'
      {...props}
    >
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M12 2.7c5.369 0 9.8 4.122 9.8 9.3s-4.431 9.3-9.8 9.3c-1.6 0-3.115-.364-4.452-1.012a.2.2 0 0 0-.068-.02l-.069.006c-1.08.28-2.194.453-3.362.525a.8.8 0 0 1-.796-1.086c.292-.76.54-1.511.713-2.269a.2.2 0 0 0-.033-.163A8.94 8.94 0 0 1 2.2 12c0-5.178 4.431-9.3 9.8-9.3m0 1.6c-4.573 0-8.2 3.49-8.2 7.7 0 1.744.617 3.355 1.665 4.651a.8.8 0 0 1 .164.65c-.095.504-.219.998-.363 1.481a.2.2 0 0 0 .221.255 15 15 0 0 0 1.866-.405.8.8 0 0 1 .595.064A8.6 8.6 0 0 0 12 19.7c4.573 0 8.2-3.49 8.2-7.7S16.573 4.3 12 4.3'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'
        d='M14.61 8.6a.79.79 0 0 1 .79.79v5.01a.79.79 0 0 1-1.58 0v-2.625a.198.198 0 0 0-.338-.14L9.75 15.368a.79.79 0 1 1-1.117-1.117l3.733-3.733a.198.198 0 0 0-.14-.338H9.6a.79.79 0 0 1 0-1.58z'
      />
    </svg>
  );
};

import React from 'react';

export interface BoardFullIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const BoardFullIcon: React.FC<BoardFullIconProps> = ({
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

        d='M9.15 15.3c.967 0 1.75.784 1.75 1.75v3a1.75 1.75 0 0 1-1.75 1.75h-5.3a1.75 1.75 0 0 1-1.75-1.75v-3c0-.966.784-1.75 1.75-1.75zm11-4.399c.967 0 1.75.784 1.75 1.75v7.4a1.75 1.75 0 0 1-1.75 1.75h-5.3a1.75 1.75 0 0 1-1.75-1.75v-7.4c0-.966.784-1.75 1.75-1.75zm-11-8.7c.967 0 1.75.784 1.75 1.75v7.4a1.75 1.75 0 0 1-1.75 1.75h-5.3a1.75 1.75 0 0 1-1.75-1.75v-7.4c0-.966.784-1.75 1.75-1.75zm11 0c.967 0 1.75.784 1.75 1.75v3a1.75 1.75 0 0 1-1.75 1.75h-5.3a1.75 1.75 0 0 1-1.75-1.75v-3c0-.966.784-1.75 1.75-1.75z'
      />
    </svg>
  );
};

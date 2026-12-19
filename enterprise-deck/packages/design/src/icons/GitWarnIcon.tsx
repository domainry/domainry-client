import React from 'react';

export interface GitWarnIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const GitWarnIcon: React.FC<GitWarnIconProps> = ({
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

        d='M12 17.75a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5M12 3.75c.966 0 1.75.784 1.75 1.75L12.8 15a.8.8 0 1 1-1.6 0l-.95-9.5c0-.966.784-1.75 1.75-1.75'
      />
    </svg>
  );
};

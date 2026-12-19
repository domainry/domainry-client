import React from 'react';

export interface FilesGroupChevronIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const FilesGroupChevronIcon: React.FC<FilesGroupChevronIconProps> = ({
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
      viewBox='0 0 16 16'
      {...props}
    >
      <path
        fill='currentColor'

        d='M3.6 6.266a.566.566 0 0 0 0 .801l4 4a.566.566 0 0 0 .8 0l4-4a.566.566 0 1 0-.8-.8L8.07 9.793a.1.1 0 0 1-.141 0L4.4 6.266a.566.566 0 0 0-.8 0'
      />
    </svg>
  );
};

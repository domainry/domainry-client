import React from 'react';

export interface SearchEditorNewIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SearchEditorNewIcon: React.FC<SearchEditorNewIconProps> = ({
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
        d='M13.5 3.6a8.3 8.3 0 0 1 6.406 13.575l2.833 2.833a.8.8 0 1 1-1.13 1.131l-2.833-2.832A8.3 8.3 0 1 1 13.5 3.6m0 1.6a6.7 6.7 0 1 0 0 13.4 6.7 6.7 0 0 0 0-13.4'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'

        d='M4.001 16.6a.8.8 0 0 1 0 1.6h-2.6a.8.8 0 1 1 0-1.6zM3.4 11.1a.8.8 0 0 1 0 1.6h-2a.8.8 0 1 1 0-1.6zM4.001 5.6a.8.8 0 0 1 0 1.6h-2.6a.8.8 0 1 1 0-1.6z'
      />
    </svg>
  );
};

import React from 'react';

export interface CursorIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CursorIcon: React.FC<CursorIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M12.953 13.814a.5.5 0 0 0 .563-.561l-1.228-9.39a.5.5 0 0 0-.85-.289L9.058 5.957 6.153 3.054a.5.5 0 0 0-.707 0L2.754 5.747a.5.5 0 0 0 0 .707l2.852 2.853-2.385 2.385a.5.5 0 0 0 .287.85zM16.685 8.2a.5.5 0 0 0 .707 0l2.12-2.122a.5.5 0 0 0 0-.707l-.883-.884a.5.5 0 0 0-.707 0L15.8 6.608a.5.5 0 0 0 0 .707zM21.5 13.125a.5.5 0 0 0 .5-.5v-1.25a.5.5 0 0 0-.5-.5h-3a.5.5 0 0 0-.5.5v1.25a.5.5 0 0 0 .5.5zM5.371 19.513a.5.5 0 0 0 .707 0L8.2 17.392a.5.5 0 0 0 0-.707l-.884-.884a.5.5 0 0 0-.707 0l-2.12 2.12a.5.5 0 0 0 0 .708zM17.922 19.513a.5.5 0 0 0 .707 0l.884-.884a.5.5 0 0 0 0-.707L17.392 15.8a.5.5 0 0 0-.707 0l-.884.884a.5.5 0 0 0 0 .707zM12.625 22a.5.5 0 0 0 .5-.5v-3a.5.5 0 0 0-.5-.5h-1.25a.5.5 0 0 0-.5.5v3a.5.5 0 0 0 .5.5z'
      />
    </svg>
  );
};

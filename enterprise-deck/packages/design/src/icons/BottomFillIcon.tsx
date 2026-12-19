import React from 'react';

export interface BottomFillIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const BottomFillIcon: React.FC<BottomFillIconProps> = ({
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
        clipRule='evenodd'
        d='M18.2002 4C20.2986 4.00021 21.9999 5.70134 22 7.7998V16.2002C21.9998 18.2986 20.2986 19.9998 18.2002 20H5.7998C3.70125 20 2.00021 18.2987 2 16.2002V7.7998C2.0001 5.70121 3.70118 4 5.7998 4H18.2002ZM3.59961 15V16.2002C3.59982 17.415 4.58491 18.3994 5.7998 18.3994H18.2002C19.4149 18.3992 20.3992 17.4149 20.3994 16.2002V15H3.59961ZM5.7998 5.59961C4.58484 5.59961 3.59971 6.58486 3.59961 7.7998V13.4004H20.3994V7.7998C20.3993 6.58499 19.415 5.59982 18.2002 5.59961H5.7998Z'
      />
    </svg>
  );
};

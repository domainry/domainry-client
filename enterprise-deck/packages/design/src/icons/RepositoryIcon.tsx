import React from 'react';

export interface RepositoryIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const RepositoryIcon: React.FC<RepositoryIconProps> = ({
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
        d='M8.00098 14.7998C8.44223 14.8003 8.80058 15.1583 8.80078 15.5996C8.80078 16.0411 8.44236 16.3989 8.00098 16.3994H6.40039C5.95856 16.3994 5.60059 16.0414 5.60059 15.5996C5.60078 15.158 5.95868 14.7998 6.40039 14.7998H8.00098Z'
        fill='currentColor'

      />
      <path
        d='M8.00098 7.60059C8.44236 7.60111 8.80078 7.95889 8.80078 8.40039C8.80058 8.84172 8.44223 9.19967 8.00098 9.2002H6.40039C5.95868 9.2002 5.60078 8.84205 5.60059 8.40039C5.60059 7.95856 5.95856 7.60059 6.40039 7.60059H8.00098Z'
        fill='currentColor'

      />
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M18.2002 4C20.2986 4.00021 21.9999 5.70134 22 7.7998V16.2002C21.9998 18.2986 20.2986 19.9998 18.2002 20H5.7998C3.70125 20 2.00021 18.2987 2 16.2002V7.7998C2.0001 5.70121 3.70118 4 5.7998 4H18.2002ZM3.59961 16.2002C3.59982 17.415 4.58491 18.3994 5.7998 18.3994H18.2002C19.4149 18.3992 20.3992 17.4149 20.3994 16.2002V12.7998H3.59961V16.2002ZM5.7998 5.59961C4.58484 5.59961 3.59971 6.58486 3.59961 7.7998V11.2002H20.3994V7.7998C20.3993 6.58499 19.415 5.59982 18.2002 5.59961H5.7998Z'
        fill='currentColor'

      />
    </svg>
  );
};

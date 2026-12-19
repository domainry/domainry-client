import React from 'react';

export interface ArchiveIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ArchiveIcon: React.FC<ArchiveIconProps> = ({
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
        d='M14 12.7998C14.4417 12.7998 14.7997 13.1579 14.7998 13.5996C14.7998 14.0414 14.4418 14.3994 14 14.3994H10C9.55817 14.3994 9.2002 14.0414 9.2002 13.5996C9.20034 13.1579 9.55826 12.7998 10 12.7998H14Z'
        fill='currentColor'
      />
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M19 3C20.5463 3 21.7997 4.25351 21.7998 5.7998V6.7998C21.7998 7.66051 21.4108 8.42978 20.7998 8.94336V17.2002C20.7996 19.2987 19.0985 21 17 21H7C4.90147 21 3.20044 19.2987 3.2002 17.2002V8.94336C2.58922 8.42978 2.2002 7.66051 2.2002 6.7998V5.7998C2.20031 4.25351 3.45367 3 5 3H19ZM4.7998 17.2002C4.80005 18.415 5.78512 19.3994 7 19.3994H17C18.2149 19.3994 19.1999 18.415 19.2002 17.2002V9.59961H4.7998V17.2002ZM5 4.59961C4.33733 4.59961 3.79992 5.13716 3.7998 5.7998V6.7998C3.7998 7.46255 4.33726 8 5 8H19C19.6627 8 20.2002 7.46255 20.2002 6.7998V5.7998C20.2001 5.13716 19.6627 4.59961 19 4.59961H5Z'
        fill='currentColor'
      />
    </svg>
  );
};

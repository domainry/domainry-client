import React from 'react';

export interface MobileIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const MobileIcon: React.FC<MobileIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M14 16.6006C14.4418 16.6006 14.7998 16.9586 14.7998 17.4004C14.7996 17.842 14.4417 18.2002 14 18.2002H10C9.55829 18.2002 9.20039 17.842 9.2002 17.4004C9.2002 16.9586 9.55817 16.6006 10 16.6006H14Z'
        fill='currentColor'

      />
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M15.2002 2C17.2986 2.00021 18.9999 3.70134 19 5.7998V18.2002C18.9998 20.2986 17.2986 21.9998 15.2002 22H8.7998C6.70125 22 5.00021 20.2987 5 18.2002V5.7998C5.0001 3.70121 6.70118 2 8.7998 2H15.2002ZM8.7998 3.59961C7.58484 3.59961 6.59971 4.58486 6.59961 5.7998V18.2002C6.59982 19.415 7.58491 20.3994 8.7998 20.3994H15.2002C16.4149 20.3992 17.3992 19.4149 17.3994 18.2002V5.7998C17.3993 4.58499 16.415 3.59982 15.2002 3.59961H8.7998Z'
        fill='currentColor'

      />
    </svg>
  );
};

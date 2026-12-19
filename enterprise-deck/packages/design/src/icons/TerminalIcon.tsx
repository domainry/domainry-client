import React from 'react';

export interface TerminalIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TerminalIcon: React.FC<TerminalIconProps> = ({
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
        d='M7.33691 9.17188C7.64929 8.8595 8.15534 8.85959 8.46777 9.17188L10.377 11.0811C10.8846 11.5887 10.8846 12.4113 10.377 12.9189L8.46777 14.8281C8.15534 15.1404 7.64929 15.1405 7.33691 14.8281C7.02454 14.5158 7.02463 14.0097 7.33691 13.6973L9.03418 12L7.33691 10.3027C7.02463 9.9903 7.02454 9.48425 7.33691 9.17188Z'
        fill='currentColor'

      />
      <path
        d='M16.2002 13.2002C16.6418 13.2004 17 13.5583 17 14C17 14.4417 16.6418 14.7996 16.2002 14.7998H12.7998C12.358 14.7998 12 14.4418 12 14C12 13.5582 12.358 13.2002 12.7998 13.2002H16.2002Z'
        fill='currentColor'

      />
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M17.2002 3C19.2986 3.00021 20.9999 4.70134 21 6.7998V17.2002C20.9998 19.2986 19.2986 20.9998 17.2002 21H6.7998C4.70125 21 3.00021 19.2987 3 17.2002V6.7998C3.0001 4.70121 4.70118 3 6.7998 3H17.2002ZM6.7998 4.59961C5.58484 4.59961 4.59971 5.58486 4.59961 6.7998V17.2002C4.59982 18.415 5.58491 19.3994 6.7998 19.3994H17.2002C18.4149 19.3992 19.3992 18.4149 19.3994 17.2002V6.7998C19.3993 5.58499 18.415 4.59982 17.2002 4.59961H6.7998Z'
        fill='currentColor'

      />
    </svg>
  );
};

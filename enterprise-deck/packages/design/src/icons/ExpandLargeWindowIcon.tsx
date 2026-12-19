import React from 'react';

export interface ExpandLargeWindowIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ExpandLargeWindowIcon: React.FC<ExpandLargeWindowIconProps> = ({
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
        d='M11 3C11.4417 3.00011 11.7997 3.35813 11.7998 3.7998C11.7998 4.24157 11.4417 4.5995 11 4.59961H6.7998C5.58484 4.59961 4.59971 5.58486 4.59961 6.7998V17.2002C4.59982 18.415 5.58491 19.3994 6.7998 19.3994H17.2002C18.4149 19.3992 19.3992 18.4149 19.3994 17.2002V13C19.3995 12.5583 19.7584 12.2002 20.2002 12.2002C20.6418 12.2004 20.9999 12.5584 21 13V17.2002C20.9998 19.2986 19.2986 20.9998 17.2002 21H6.7998C4.70125 21 3.00021 19.2987 3 17.2002V6.7998C3.0001 4.70121 4.70118 3 6.7998 3H11Z'
      />
      <path
        fill='currentColor'
        d='M18.2002 3C19.7465 3 20.9999 4.25349 21 5.7998V9C20.9999 9.44174 20.642 9.7998 20.2002 9.7998C19.7584 9.7998 19.4005 9.44174 19.4004 9V5.7998C19.4004 5.77715 19.3977 5.75476 19.3965 5.73242L12.5645 12.5654C12.252 12.8778 11.746 12.8778 11.4336 12.5654C11.1212 12.253 11.1212 11.747 11.4336 11.4346L18.2646 4.60254C18.2433 4.60141 18.2218 4.59961 18.2002 4.59961H15C14.5583 4.5995 14.2002 4.24157 14.2002 3.7998C14.2003 3.35813 14.5583 3.00011 15 3H18.2002Z'
      />
    </svg>
  );
};

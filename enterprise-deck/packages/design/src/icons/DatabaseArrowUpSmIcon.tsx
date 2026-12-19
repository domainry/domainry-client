import React from 'react';

export interface DatabaseArrowUpSmIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DatabaseArrowUpSmIcon: React.FC<DatabaseArrowUpSmIconProps> = ({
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
        d='M7.62333 2.28975C7.83161 2.08148 8.16896 2.08148 8.37724 2.28975L11.7106 5.62309C11.9188 5.83138 11.9188 6.16875 11.7106 6.37699C11.5023 6.58524 11.165 6.58517 10.9567 6.37699L8.76135 4.18168C8.72328 4.14365 8.66592 4.13255 8.61617 4.15304C8.56638 4.17366 8.53353 4.22219 8.53349 4.27608V13.3334C8.53343 13.6278 8.29476 13.8665 8.00029 13.8666C7.70577 13.8666 7.46714 13.6279 7.46708 13.3334V4.27608C7.46704 4.22224 7.43412 4.17369 7.3844 4.15304C7.33464 4.13252 7.2773 4.14364 7.23922 4.18168L5.04391 6.37699C4.83566 6.58524 4.49829 6.58517 4.29 6.37699C4.08172 6.16872 4.08172 5.83137 4.29 5.62309L7.62333 2.28975Z'
      />
    </svg>
  );
};

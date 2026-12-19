import React from 'react';

export interface DatabaseArrowDownSmIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DatabaseArrowDownSmIcon: React.FC<DatabaseArrowDownSmIconProps> = ({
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
        d='M8.00029 2.13354C8.29477 2.1336 8.53346 2.37226 8.53349 2.66675V11.724C8.53353 11.7779 8.56638 11.8265 8.61617 11.8471C8.66591 11.8676 8.72329 11.8565 8.76135 11.8184L10.9567 9.62313C11.165 9.41493 11.5023 9.41488 11.7106 9.62313C11.9188 9.83138 11.9188 10.1688 11.7106 10.377L8.37724 13.7104C8.16897 13.9186 7.83161 13.9186 7.62333 13.7104L4.29 10.377C4.08172 10.1688 4.08172 9.83141 4.29 9.62313C4.49828 9.41493 4.83565 9.41488 5.04391 9.62313L7.23922 11.8184C7.2773 11.8565 7.33465 11.8676 7.3844 11.8471C7.43413 11.8264 7.46704 11.7779 7.46708 11.724V2.66675C7.46711 2.37222 7.70575 2.13354 8.00029 2.13354Z'
      />
    </svg>
  );
};

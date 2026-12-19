import React from 'react';

export interface SearchIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SearchIcon: React.FC<SearchIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M10.7988 2.5C15.3828 2.5 19.0986 6.2159 19.0986 10.7998C19.0986 12.8035 18.3882 14.6411 17.2061 16.0752L21.0654 19.9336C21.3778 20.246 21.3777 20.753 21.0654 21.0654C20.753 21.3778 20.246 21.3778 19.9336 21.0654L16.0752 17.2061C14.6409 18.3888 12.8031 19.0996 10.7988 19.0996C6.21486 19.0996 2.49902 15.3838 2.49902 10.7998C2.49909 6.2159 6.21491 2.5 10.7988 2.5ZM10.7988 4.09961C7.09856 4.09961 4.0987 7.09955 4.09863 10.7998C4.09863 14.5001 7.09852 17.5 10.7988 17.5C12.6311 17.5 14.2904 16.7632 15.5 15.5713C15.511 15.5588 15.5223 15.5461 15.5342 15.5342C15.5473 15.521 15.5614 15.5091 15.5752 15.4971C16.7645 14.2878 17.499 12.6298 17.499 10.7998C17.499 7.09955 14.4991 4.09961 10.7988 4.09961Z'
        clipRule='evenodd'
      />
    </svg>
  );
};

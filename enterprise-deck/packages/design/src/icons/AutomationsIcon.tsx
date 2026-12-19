import React from 'react';

export interface AutomationsIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const AutomationsIcon: React.FC<AutomationsIconProps> = ({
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
        d='M12.0312 8.58398C12.4729 8.58398 12.8308 8.94217 12.8311 9.38379V13.9336C12.8311 14.3754 12.4731 14.7334 12.0312 14.7334C11.5894 14.7334 11.2314 14.3754 11.2314 13.9336V9.38379C11.2317 8.94217 11.5896 8.58398 12.0312 8.58398Z'
        fill='currentColor'

      />
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M11.8896 4.2002C14.1976 4.20031 16.307 5.04359 17.9326 6.43555L19.4346 4.93457C19.747 4.62229 20.254 4.62132 20.5664 4.93359C20.8788 5.24598 20.8778 5.753 20.5654 6.06543L19.0566 7.57324C20.3887 9.18237 21.1895 11.2478 21.1895 13.5C21.1895 18.6361 17.0257 22.7995 11.8896 22.7998C6.7534 22.7998 2.58887 18.6362 2.58887 13.5C2.58887 8.36375 6.7534 4.2002 11.8896 4.2002ZM11.8896 5.7998C7.63706 5.7998 4.18945 9.24741 4.18945 13.5C4.18945 17.7526 7.63706 21.2002 11.8896 21.2002C16.142 21.1999 19.5898 17.7524 19.5898 13.5C19.5898 9.24757 16.142 5.80007 11.8896 5.7998Z'
        fill='currentColor'

      />
      <path
        d='M16 1.39941C16.4418 1.39941 16.7998 1.75739 16.7998 2.19922C16.7996 2.64086 16.4417 2.99902 16 2.99902H8C7.5583 2.99902 7.20041 2.64086 7.2002 2.19922C7.2002 1.75739 7.55817 1.39941 8 1.39941H16Z'
        fill='currentColor'

      />
    </svg>
  );
};

import React from 'react';

export interface VerifyIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const VerifyIcon: React.FC<VerifyIconProps> = ({ size = 24, className = '', ...props }) => {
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
      <g clipPath='url(#verify-clip0_319_10)'>
        <path
          fill='currentColor'
          fillRule='evenodd'
          d='M17.5 1.125a.5.5 0 0 1 .5.5v.75a.5.5 0 0 1-.5.5h-1.61v4.443l3.42 7.092v.001l2.346 4.862a2.513 2.513 0 0 1-2.262 3.602H4.61a2.51 2.51 0 0 1-2.26-3.605L8.133 7.316V2.875H6.5a.5.5 0 0 1-.5-.5v-.75a.5.5 0 0 1 .5-.5zm-1.271 13.787c-1.113-.272-2.452-.254-3.669.76-1.783 1.485-3.753 1.469-5.2 1.115a8.2 8.2 0 0 1-1.587-.575l-1.849 3.82a.762.762 0 0 0 .686 1.093h14.784a.762.762 0 0 0 .686-1.093l-2.135-4.424a6.588 6.588 0 0 0-1.716-.696M9.884 7.72l-.088.18-3.261 6.738c.329.157.756.33 1.242.449 1.11.271 2.446.255 3.663-.76 1.783-1.485 3.756-1.468 5.204-1.115l.165.043-2.583-5.356-.087-.18V2.876H9.884z'
          clipRule='evenodd'
        />
      </g>
      <defs>
        <clipPath id='verify-clip0_319_10'>
          <path fill='currentColor' d='M0 0h24v24H0z' />
        </clipPath>
      </defs>
    </svg>
  );
};

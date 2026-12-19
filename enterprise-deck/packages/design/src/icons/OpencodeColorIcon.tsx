import React from 'react';

export interface OpencodeColorIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const OpencodeColorIcon: React.FC<OpencodeColorIconProps> = ({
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
      viewBox='0 0 512 512'
      {...props}
    >
      <rect width='512' height='512' fill='#131010' />
      <path fill='#5A5858' d='M320 224v128H192V224h128Z' />
      <path
        fill='#fff'
        fillRule='evenodd'
        d='M384 416H128V96h256v320ZM320 160H192v192h128V160Z'
        clipRule='evenodd'
      />
    </svg>
  );
};

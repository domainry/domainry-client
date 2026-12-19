import React from 'react';

export interface HintiFillingIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const HintiFillingIcon: React.FC<HintiFillingIconProps> = ({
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
        fillRule='evenodd'
        clipRule='evenodd'
        d='M12 2C17.5227 2.00011 21.9999 6.4773 22 12C21.9999 17.5227 17.5227 21.9999 12 22C6.47722 22 2.00011 17.5228 2 12C2.0001 6.47724 6.47721 2 12 2ZM12.001 14.0996C11.4764 14.0996 11.0509 14.5252 11.0508 15.0498C11.0508 15.5745 11.4763 16 12.001 16C12.5256 15.9999 12.9512 15.5744 12.9512 15.0498C12.9511 14.5253 12.5255 14.0997 12.001 14.0996ZM12 8.2002C11.5582 8.2002 11.2002 8.55817 11.2002 9V12C11.2002 12.4418 11.5582 12.7998 12 12.7998C12.4418 12.7998 12.7998 12.4418 12.7998 12V9C12.7998 8.55817 12.4418 8.2002 12 8.2002Z'
        fill='currentColor'

      />
    </svg>
  );
};

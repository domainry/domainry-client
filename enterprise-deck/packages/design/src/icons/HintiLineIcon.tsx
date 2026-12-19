import React from 'react';

export interface HintiLineIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const HintiLineIcon: React.FC<HintiLineIconProps> = ({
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
        d='M12.001 14.0996C12.5255 14.0997 12.9511 14.5253 12.9512 15.0498C12.9512 15.5744 12.5256 15.9999 12.001 16C11.4763 16 11.0508 15.5745 11.0508 15.0498C11.0509 14.5252 11.4764 14.0996 12.001 14.0996Z'
        fill='currentColor'

      />
      <path
        d='M11.999 8.2002C12.4409 8.2002 12.7988 8.55817 12.7988 9V12C12.7988 12.4418 12.4409 12.7998 11.999 12.7998C11.5572 12.7998 11.1992 12.4418 11.1992 12V9C11.1992 8.55817 11.5572 8.2002 11.999 8.2002Z'
        fill='currentColor'

      />
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M12 2C17.5227 2.00011 21.9999 6.4773 22 12C21.9999 17.5227 17.5227 21.9999 12 22C6.47722 22 2.00011 17.5228 2 12C2.0001 6.47724 6.47721 2 12 2ZM12 3.59961C7.36087 3.59961 3.59971 7.36089 3.59961 12C3.59971 16.6391 7.36087 20.3994 12 20.3994C16.639 20.3993 20.3993 16.639 20.3994 12C20.3993 7.36096 16.639 3.59971 12 3.59961Z'
        fill='currentColor'

      />
    </svg>
  );
};

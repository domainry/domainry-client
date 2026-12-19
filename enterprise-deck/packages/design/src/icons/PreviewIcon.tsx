import React from 'react';

export interface PreviewIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const PreviewIcon: React.FC<PreviewIconProps> = ({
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
        d='M18 19.4004C18.4418 19.4004 18.7998 19.7584 18.7998 20.2002C18.7997 20.6419 18.4418 21 18 21H6C5.55823 21 5.20029 20.6419 5.2002 20.2002C5.2002 19.7584 5.55817 19.4004 6 19.4004H18Z'
        fill='currentColor'

      />
      <path
        d='M10.5 8.80078C10.5 8.32651 11.041 8.03943 11.4521 8.2959L14.0166 9.89551C14.3947 10.1315 14.3946 10.6683 14.0166 10.9043L11.4521 12.5039C11.0411 12.7603 10.5003 12.474 10.5 12V8.80078Z'
        fill='currentColor'

      />
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M18.2002 3C20.2987 3.0001 21.9999 4.70127 22 6.7998V14C21.9999 16.0985 20.2987 17.7997 18.2002 17.7998H5.7998C3.70118 17.7998 2.0001 16.0986 2 14V6.7998C2.0001 4.70121 3.70118 3 5.7998 3H18.2002ZM5.7998 4.59961C4.58484 4.59961 3.59971 5.58486 3.59961 6.7998V14C3.59971 15.2149 4.58484 16.2002 5.7998 16.2002H18.2002C19.4151 16.2001 20.4003 15.2149 20.4004 14V6.7998C20.4003 5.58493 19.4151 4.59971 18.2002 4.59961H5.7998Z'
        fill='currentColor'

      />
    </svg>
  );
};

import React from 'react';

export interface WarnFillingIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const WarnFillingIcon: React.FC<WarnFillingIconProps> = ({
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
        d='M9.59356 4.48344C10.6789 2.65808 13.3218 2.65797 14.407 4.48344L21.5916 16.5694C22.7005 18.4354 21.3559 20.7991 19.1854 20.7998H4.81622C2.64499 20.7998 1.29971 18.4358 2.40899 16.5694L9.59356 4.48344ZM12.0008 15.0997C11.4762 15.0997 11.0507 15.5253 11.0506 16.0498C11.0506 16.5745 11.4761 17 12.0008 17C12.5253 16.9998 12.951 16.5744 12.951 16.0498C12.9509 15.5254 12.5252 15.0999 12.0008 15.0997ZM11.9998 9.20024C11.558 9.20024 11.2 9.55822 11.2 10V13C11.2 13.4418 11.558 13.7998 11.9998 13.7998C12.4415 13.7997 12.7996 13.4418 12.7996 13V10C12.7996 9.55828 12.4416 9.20034 11.9998 9.20024Z'
        fill='currentColor'

      />
    </svg>
  );
};

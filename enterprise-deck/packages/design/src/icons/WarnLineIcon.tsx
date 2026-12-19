import React from 'react';

export interface WarnLineIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const WarnLineIcon: React.FC<WarnLineIconProps> = ({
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
        d='M12.0008 15.0996C12.5252 15.0998 12.9499 15.5253 12.95 16.0498C12.95 16.5743 12.5253 16.9998 12.0008 17C11.4761 17 11.0506 16.5744 11.0506 16.0498C11.0507 15.5252 11.4762 15.0996 12.0008 15.0996Z'
        fill='currentColor'

      />
      <path
        d='M11.9988 9.20017C12.4406 9.20027 12.7986 9.55821 12.7986 9.99997V13C12.7986 13.4417 12.4406 13.7997 11.9988 13.7998C11.557 13.7998 11.199 13.4418 11.199 13V9.99997C11.199 9.55815 11.557 9.20017 11.9988 9.20017Z'
        fill='currentColor'

      />
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M9.59356 4.48337C10.6789 2.65791 13.3218 2.65786 14.407 4.48337L21.5916 16.5693C22.7008 18.4355 21.3562 20.7993 19.1854 20.7998H4.81622C2.64499 20.7998 1.29971 18.4357 2.40899 16.5693L9.59356 4.48337ZM13.032 5.30075C12.567 4.51857 11.4348 4.5188 10.9695 5.30075L3.78497 17.3867C3.30947 18.1866 3.88566 19.2002 4.81622 19.2002H19.1854C20.1154 19.1996 20.6918 18.1864 20.2166 17.3867L13.032 5.30075Z'
        fill='currentColor'

      />
    </svg>
  );
};

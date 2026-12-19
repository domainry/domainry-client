import React from 'react';

export interface PenLineIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const PenLineIcon: React.FC<PenLineIconProps> = ({
  size = 13,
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
      viewBox='0 0 13 13'
      {...props}
    >
      <path
        fill='currentColor'
        fillRule='evenodd'
        clipRule='evenodd'
        d='M8.82876 0.292814C9.2193 -0.0975516 9.85235 -0.0976576 10.2428 0.292814L12.4518 2.5018C12.8422 2.89228 12.8421 3.52537 12.4518 3.91586L4.31444 12.0532L0.792952 12.7323C0.329835 12.8215 -0.0767532 12.4148 0.0123529 11.9517L0.691389 8.43018L8.82876 0.292814ZM1.83071 9.0337L1.38149 11.3625L3.71027 10.9133L11.414 3.20883L9.53514 1.32992L1.83071 9.0337Z'

      />
      <path
        d='M12.6667 11.3462C12.8507 11.3462 12.9999 11.4955 13 11.6795V12.1795C13 12.3636 12.8507 12.5129 12.6667 12.5129H6.66665C6.48256 12.5129 6.33332 12.3636 6.33332 12.1795V11.6795C6.33341 11.4955 6.48262 11.3462 6.66665 11.3462H12.6667Z'
        fill='currentColor'

      />
    </svg>
  );
};

import React from 'react';

export interface ArrowDownAIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ArrowDownAIcon: React.FC<ArrowDownAIconProps> = ({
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
        d='M17.4345 8.43454C17.7469 8.12212 18.253 8.12212 18.5654 8.43454C18.8778 8.74696 18.8778 9.25298 18.5654 9.5654L12.5654 15.5654C12.2529 15.8778 11.7469 15.8778 11.4345 15.5654L5.43451 9.5654C5.12209 9.25298 5.12209 8.74696 5.43451 8.43454C5.74693 8.12212 6.25295 8.12212 6.56537 8.43454L11.9999 13.8691L17.4345 8.43454Z'
        fill='currentColor'

      />
    </svg>
  );
};

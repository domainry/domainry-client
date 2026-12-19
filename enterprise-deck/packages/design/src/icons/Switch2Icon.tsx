import React from 'react';

export interface Switch2IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Switch2Icon: React.FC<Switch2IconProps> = ({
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
        d='M21.0001 9.60053C21.3235 9.60051 21.6154 9.40517 21.7393 9.10638C21.8628 8.80763 21.794 8.46397 21.5655 8.23529L16.5655 3.23529C16.2531 2.92287 15.747 2.92287 15.4346 3.23529C15.1223 3.54772 15.1223 4.05377 15.4346 4.36615L19.0694 8.00092H3.50006C3.05823 8.00092 2.70026 8.35889 2.70026 8.80072C2.70042 9.24241 3.05833 9.60053 3.50006 9.60053H21.0001Z'
        fill='currentColor'

      />
      <path
        d='M7.93463 20.8652C8.24705 21.1776 8.75307 21.1776 9.06549 20.8652C9.37786 20.5527 9.37789 20.0467 9.06549 19.7343L5.43072 16.0995H21.0001C21.4419 16.0995 21.7999 15.7416 21.7999 15.2997C21.7997 14.8581 21.4418 14.4999 21.0001 14.4999H3.50006C3.17664 14.5 2.88465 14.6953 2.7608 14.9941C2.63729 15.2928 2.70615 15.6365 2.93463 15.8652L7.93463 20.8652Z'
        fill='currentColor'

      />
    </svg>
  );
};

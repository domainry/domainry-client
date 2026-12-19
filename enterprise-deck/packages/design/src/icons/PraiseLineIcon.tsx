import React from 'react';

export interface PraiseLineIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const PraiseLineIcon: React.FC<PraiseLineIconProps> = ({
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
        fill='currentColor'

        fillRule='evenodd'
        d='M13.485 2.087a4.404 4.404 0 0 1 3.106 6.053l-.372.86h1.023c2.517 0 4.338 2.403 3.658 4.827l-1.618 5.765A3.3 3.3 0 0 1 16.105 22H6.3A3.3 3.3 0 0 1 3 18.7v-6.4A3.3 3.3 0 0 1 6.3 9h1.085a1.7 1.7 0 0 0 1.457-.825l3.306-5.51.054-.083a1.25 1.25 0 0 1 1.283-.495m-3.271 6.91A3.3 3.3 0 0 1 8.8 10.28V20.4h7.305a1.7 1.7 0 0 0 1.637-1.241l1.618-5.765a2.2 2.2 0 0 0-2.118-2.795h-1.861a1.05 1.05 0 0 1-.964-1.466l.706-1.628a2.805 2.805 0 0 0-1.74-3.792zM6.3 10.6a1.7 1.7 0 0 0-1.7 1.7v6.4a1.7 1.7 0 0 0 1.7 1.7h.9v-9.8z'
        clipRule='evenodd'
      />
    </svg>
  );
};

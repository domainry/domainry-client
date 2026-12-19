import React from 'react';

export interface CheckIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CheckIcon: React.FC<CheckIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M19.634 6.03436C19.9464 5.72194 20.4534 5.72195 20.7658 6.03436C21.0779 6.34673 21.0779 6.85286 20.7658 7.16522L10.2726 17.6584C9.56998 18.3611 8.43078 18.3616 7.72772 17.6594L3.23456 13.1711C2.92217 12.859 2.92178 12.3528 3.23358 12.0402C3.54584 11.7276 4.05284 11.727 4.36542 12.0392L8.85858 16.5275C8.93667 16.6053 9.06278 16.6054 9.14081 16.5275L19.634 6.03436Z'
      />
    </svg>
  );
};

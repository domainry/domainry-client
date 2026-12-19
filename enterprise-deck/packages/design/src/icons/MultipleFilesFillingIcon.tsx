import React from 'react';

export interface MultipleFilesFillingIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const MultipleFilesFillingIcon: React.FC<MultipleFilesFillingIconProps> = ({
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
        d='M2.5 7C2.77614 7 3 7.22386 3 7.5V19C3 19.2761 3.22386 19.5 3.5 19.5H19.5C19.7761 19.5 20 19.7239 20 20V21C20 21.2761 19.7761 21.5 19.5 21.5H3C1.89543 21.5 1 20.6046 1 19.5V7.5C1 7.22386 1.22386 7 1.5 7H2.5Z'
      />
      <path
        fill='currentColor'
        d='M9.76465 2.5127C10.2869 2.57202 10.7685 2.83583 11.1006 3.25098L11.2432 3.42969C11.2456 3.43273 11.2485 3.43542 11.251 3.43848L12.4248 4.90625C12.4722 4.96554 12.5442 4.99999 12.6201 5H21C22.1046 5 23 5.89543 23 7V16L22.9902 16.2002C22.8947 17.1416 22.1416 17.8947 21.2002 17.9902L21 18H6.5L6.2959 17.9902C5.35441 17.8948 4.60628 17.1417 4.51074 16.2002L4.5 16V4.5C4.5 3.39543 5.39543 2.5 6.5 2.5H9.53906L9.76465 2.5127Z'
      />
    </svg>
  );
};

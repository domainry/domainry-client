import React from 'react';

export interface ForwardPlanWindowIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ForwardPlanWindowIcon: React.FC<ForwardPlanWindowIconProps> = ({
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

        d='M15.228 3.241a.8.8 0 0 1 1.13-.013l4.2 4.1a.8.8 0 0 1 .207.802l-.008.025-.018.05-.01.023-.024.047-.006.012-.032.052-.01.014a1 1 0 0 1-.085.106l-4.1 4.2a.8.8 0 0 1-1.145-1.118L18.102 8.7H9.95a5.351 5.351 0 0 0 0 10.7h4.55a.8.8 0 0 1 0 1.6H9.95a6.95 6.95 0 1 1 0-13.9h8.086l-2.795-2.727a.8.8 0 0 1-.014-1.13'
      />
    </svg>
  );
};

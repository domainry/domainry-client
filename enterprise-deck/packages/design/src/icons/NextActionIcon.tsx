import React from 'react';

export interface NextActionIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const NextActionIcon: React.FC<NextActionIconProps> = ({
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
        d='M21.019 8.764a.75.75 0 0 1 .478.704l-.004.59a.75.75 0 0 1-.486.698l-6.198 2.324 5.147 5.147a.5.5 0 0 1 0 .707l-.522.522a.5.5 0 0 1-.707 0L13.58 14.31l-2.324 6.197a.75.75 0 0 1-.698.486l-.59.004a.75.75 0 0 1-.704-.478L2.677 3.58a.75.75 0 0 1 .169-.802l.433-.433a.75.75 0 0 1 .802-.169zM10.246 18.25l2.143-5.713a.5.5 0 0 1 .114-.178l.355-.355q.076-.076.178-.114l5.713-2.143-13.914-5.41z'
      />
    </svg>
  );
};

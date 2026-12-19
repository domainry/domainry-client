import React from 'react';

export interface PraiseFillingIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const PraiseFillingIcon: React.FC<PraiseFillingIconProps> = ({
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
        d='M13.566 2.055a3.42 3.42 0 0 1 2.605 4.474L15.32 9h1.987c2.484 0 4.281 2.372 3.61 4.764L19.252 19.7a3.15 3.15 0 0 1-3.033 2.3H6.149A3.15 3.15 0 0 1 3 18.85v-6.7A3.15 3.15 0 0 1 6.15 9H7.5c.533 0 1.029-.274 1.312-.725l3.591-5.712.102-.138c.26-.3.662-.445 1.06-.37M7.8 11.2a.8.8 0 0 0-.8.8v7a.8.8 0 1 0 1.6 0v-7a.8.8 0 0 0-.8-.8'
        clipRule='evenodd'
      />
    </svg>
  );
};

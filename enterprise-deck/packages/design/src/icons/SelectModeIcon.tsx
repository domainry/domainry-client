import React from 'react';

export interface SelectModeIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SelectModeIcon: React.FC<SelectModeIconProps> = ({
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

        d='M2.4 9.2a6.8 6.8 0 0 1 13.464-1.36.8.8 0 0 1-1.568.319 5.2 5.2 0 1 0-6.137 6.137.8.8 0 0 1-.318 1.568A6.8 6.8 0 0 1 2.4 9.2'
      />
      <path
        fill='currentColor'

        d='m11.459 10.012.18.039 8.937 2.595a1.282 1.282 0 0 1 .549 2.137l-1.038 1.039 1.138 1.137c.5.5.5 1.312 0 1.813l-2.454 2.453c-.5.5-1.312.5-1.812 0l-1.138-1.138-1.038 1.038c-.69.69-1.866.388-2.137-.549L10.05 11.64a1.283 1.283 0 0 1 1.408-1.628m2.573 9.6 1.79-1.788 2.043 2.043 2.002-2.002-2.043-2.043 1.788-1.79-7.863-2.283z'
      />
    </svg>
  );
};

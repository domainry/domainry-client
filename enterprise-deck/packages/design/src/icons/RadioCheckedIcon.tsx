import React from 'react';

export interface RadioCheckedIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const RadioCheckedIcon: React.FC<RadioCheckedIconProps> = ({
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

        d='M17 12a5 5 0 0 0-4.743-4.993L12 7a5 5 0 1 0 0 10v5C6.477 22 2 17.523 2 12S6.477 2 12 2s10 4.477 10 10-4.477 10-10 10v-5a5 5 0 0 0 4.993-4.743z'
      />
    </svg>
  );
};

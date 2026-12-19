import React from 'react';

export interface SubstractIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SubstractIcon: React.FC<SubstractIconProps> = ({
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
      viewBox='0 0 11 11'
      {...props}
    >
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M5.438 0a5.437 5.437 0 1 1 0 10.875A5.437 5.437 0 0 1 5.438 0m1.56 3.611a.25.25 0 0 0-.353 0L5.438 4.82 4.23 3.61a.25.25 0 0 0-.354 0l-.265.265a.25.25 0 0 0 0 .354L4.82 5.437 3.61 6.646a.25.25 0 0 0 0 .354l.265.265a.25.25 0 0 0 .354 0l1.207-1.208 1.208 1.208a.25.25 0 0 0 .354 0l.265-.265a.25.25 0 0 0 0-.354L6.056 5.438 7.264 4.23a.25.25 0 0 0 0-.354z'
        clipRule='evenodd'
      />
    </svg>
  );
};

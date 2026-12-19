import React from 'react';

export interface StepOnLineIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const StepOnLineIcon: React.FC<StepOnLineIconProps> = ({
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
        d='M17.7 2A3.3 3.3 0 0 1 21 5.3v6.4a3.3 3.3 0 0 1-3.3 3.3h-1.085a1.7 1.7 0 0 0-1.457.825l-3.305 5.51-.055.083a1.25 1.25 0 0 1-1.283.495 4.404 4.404 0 0 1-3.106-6.054L7.781 15H6.758C4.24 15 2.42 12.596 3.1 10.173l1.618-5.765A3.3 3.3 0 0 1 7.895 2zM7.895 3.6a1.7 1.7 0 0 0-1.637 1.24L4.64 10.606A2.2 2.2 0 0 0 6.758 13.4h1.861c.756 0 1.264.774.964 1.467l-.706 1.628a2.805 2.805 0 0 0 1.74 3.792l3.17-5.285a3.3 3.3 0 0 1 1.413-1.283V3.6zm8.905 9.8h.9a1.7 1.7 0 0 0 1.7-1.7V5.3a1.7 1.7 0 0 0-1.7-1.7h-.9z'
        clipRule='evenodd'
      />
    </svg>
  );
};

import React from 'react';

export interface MultipleFilesIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const MultipleFilesIcon: React.FC<MultipleFilesIconProps> = ({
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
        d='M11.38 2.2a2.8 2.8 0 0 1 2.127.977l.602.704a1.2 1.2 0 0 0 .912.419h4.18c1.546 0 2.8 1.254 2.8 2.8V13a2.8 2.8 0 0 1-2.8 2.8h-.2V18a2.8 2.8 0 0 1-2.8 2.8h-11.4A2.8 2.8 0 0 1 2 18v-8a2.8 2.8 0 0 1 2.8-2.8h.201V5a2.8 2.8 0 0 1 2.8-2.8zM4.8 8.8A1.2 1.2 0 0 0 3.6 10v8a1.2 1.2 0 0 0 1.2 1.2h11.401a1.2 1.2 0 0 0 1.2-1.2v-2.2H7.8A2.8 2.8 0 0 1 5 13V8.8zm3-5A1.2 1.2 0 0 0 6.6 5v8a1.2 1.2 0 0 0 1.2 1.2h11.401a1.2 1.2 0 0 0 1.2-1.2V7.1a1.2 1.2 0 0 0-1.2-1.2h-4.18a2.8 2.8 0 0 1-2.126-.978l-.603-.703a1.2 1.2 0 0 0-.911-.42z'
        clipRule='evenodd'
      />
    </svg>
  );
};

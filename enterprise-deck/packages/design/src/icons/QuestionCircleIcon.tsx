import React from 'react';

export interface QuestionCircleIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const QuestionCircleIcon: React.FC<QuestionCircleIconProps> = ({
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

        d='M12 16.5a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6M12 5.125a3.875 3.875 0 0 1 2.868 6.48c-.53.583-1 1.017-1.413 1.553-.39.508-.58.934-.58 1.342v.3a.2.2 0 0 1-.2.2h-1.35a.2.2 0 0 1-.2-.2v-.3c0-.973.456-1.777.943-2.41.465-.604 1.106-1.223 1.505-1.661A2.125 2.125 0 1 0 9.884 8.8c-.01.11-.099.2-.209.2h-1.35c-.11 0-.2-.09-.195-.2A3.875 3.875 0 0 1 12 5.125'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M12 1.125c6.006 0 10.875 4.869 10.875 10.875S18.006 22.875 12 22.875 1.125 18.006 1.125 12 5.994 1.125 12 1.125m0 1.75a9.125 9.125 0 1 0 0 18.25 9.125 9.125 0 0 0 0-18.25'
        clipRule='evenodd'
      />
    </svg>
  );
};

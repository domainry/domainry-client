import React from 'react';

export interface StepOnFillingIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const StepOnFillingIcon: React.FC<StepOnFillingIconProps> = ({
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
        d='M17.85 2A3.15 3.15 0 0 1 21 5.15v6.7A3.15 3.15 0 0 1 17.85 15H16.5c-.534 0-1.03.274-1.313.726l-3.591 5.711-.102.138c-.26.3-.662.445-1.06.37a3.42 3.42 0 0 1-2.605-4.473L8.68 15H6.692c-2.483 0-4.281-2.372-3.61-4.764L4.748 4.3A3.15 3.15 0 0 1 7.781 2zM16.2 4.2a.8.8 0 0 0-.8.8v7a.8.8 0 1 0 1.6 0V5a.8.8 0 0 0-.8-.8'
        clipRule='evenodd'
      />
    </svg>
  );
};

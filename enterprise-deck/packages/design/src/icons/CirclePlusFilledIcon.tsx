import React from 'react';

export interface CirclePlusFilledIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CirclePlusFilledIcon: React.FC<CirclePlusFilledIconProps> = ({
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
        d='M12 22.875c6.006 0 10.875-4.869 10.875-10.875S18.006 1.125 12 1.125 1.125 5.994 1.125 12 5.994 22.875 12 22.875m.375-14.75a.5.5 0 0 0-.5-.5h-.75a.5.5 0 0 0-.5.5v2.5h-2.5a.5.5 0 0 0-.5.5v.75a.5.5 0 0 0 .5.5h2.5v2.5a.5.5 0 0 0 .5.5h.75a.5.5 0 0 0 .5-.5v-2.5h2.5a.5.5 0 0 0 .5-.5v-.75a.5.5 0 0 0-.5-.5h-2.5z'
        clipRule='evenodd'
      />
    </svg>
  );
};

import React from 'react';

export interface BrowserIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const BrowserIcon: React.FC<BrowserIconProps> = ({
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
        d='M14.443 7.328c1.402-.568 2.797.827 2.229 2.229l-1.49 3.676a3.54 3.54 0 0 1-1.949 1.949l-3.676 1.49c-1.402.568-2.797-.827-2.229-2.229l1.49-3.676a3.54 3.54 0 0 1 1.949-1.949zm.6 1.483-3.676 1.49c-.485.196-.87.581-1.066 1.066l-1.49 3.677c-.014.033-.012.052-.01.064a.1.1 0 0 0 .034.057q.03.03.057.033c.012.003.031.005.064-.008l3.677-1.49c.485-.197.87-.582 1.066-1.067l1.49-3.677c.014-.033.012-.052.01-.064a.1.1 0 0 0-.034-.057.1.1 0 0 0-.057-.033c-.012-.003-.031-.005-.064.009'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M12 2c5.523 0 10 4.477 10 10s-4.477 10-10 10S2 17.523 2 12 6.477 2 12 2m0 1.6a8.4 8.4 0 1 0 .001 16.801A8.4 8.4 0 0 0 12 3.6'
        clipRule='evenodd'
      />
    </svg>
  );
};

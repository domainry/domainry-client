import React from 'react';

export interface SummaryIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const SummaryIcon: React.FC<SummaryIconProps> = ({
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
        d='M17 11a6 6 0 1 1 0 12 6 6 0 0 1 0-12m2.597 3.76a.2.2 0 0 0-.283-.004l-3.32 3.219a.2.2 0 0 1-.278 0l-1.07-1.038a.2.2 0 0 0-.283.004l-.766.79a.2.2 0 0 0 .005.284l1.731 1.677a.75.75 0 0 0 1.045 0l3.98-3.86a.2.2 0 0 0 .005-.283z'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'
        d='M15.729 1.508a1.5 1.5 0 0 1 .912.431l3.12 3.122a1.5 1.5 0 0 1 .44 1.06v3.547a8 8 0 0 0-1.75-.535V7.375h-3a1.125 1.125 0 0 1-1.125-1.125v-3H5.701a.25.25 0 0 0-.25.25v17c0 .138.112.25.25.25h4.233c.34.64.765 1.228 1.26 1.75H5.7a2 2 0 0 1-1.99-1.796l-.01-.204v-17a2 2 0 0 1 1.796-1.99l.204-.01h9.88z'
      />
      <path
        fill='currentColor'
        d='M12.5 10.125a.5.5 0 0 1 .5.5v.75a.5.5 0 0 1-.5.5h-5a.5.5 0 0 1-.5-.5v-.75a.5.5 0 0 1 .5-.5zM12.5 6.125a.5.5 0 0 1 .5.5v.75a.5.5 0 0 1-.5.5h-5a.5.5 0 0 1-.5-.5v-.75a.5.5 0 0 1 .5-.5z'
      />
    </svg>
  );
};

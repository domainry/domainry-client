import React from 'react';

export interface HistoryIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const HistoryIcon: React.FC<HistoryIconProps> = ({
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

        d='M12 2.5c5.246 0 9.499 4.254 9.499 9.5S17.246 21.5 12 21.5A9.5 9.5 0 0 1 2.5 12a.8.8 0 0 1 1.6 0 7.9 7.9 0 1 0 1.613-4.784l1.446-.18a.801.801 0 0 1 .2 1.587l-3.096.388a.8.8 0 0 1-.887-.654L2.803 5.14a.8.8 0 1 1 1.575-.28l.214 1.196A9.48 9.48 0 0 1 12 2.5'
      />
      <path
        fill='currentColor'

        d='M12 7a.8.8 0 0 1 .8.8v3.37c0 .319.127.624.351.85l1.814 1.814a.8.8 0 1 1-1.131 1.13l-1.813-1.813a2.8 2.8 0 0 1-.82-1.98V7.8A.8.8 0 0 1 12 7'
      />
    </svg>
  );
};

import React from 'react';

export interface Document2FillingIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Document2FillingIcon: React.FC<Document2FillingIconProps> = ({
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

        d='M4.32 5.87a.5.5 0 0 1 .5.5v13.3c0 .38.12.5.5.5h10.8a.5.5 0 0 1 .5.5v1.2a.5.5 0 0 1-.5.5H4.62a2 2 0 0 1-2-2v-14a.5.5 0 0 1 .5-.5z'
      />
      <path
        fill='currentColor'

        d='M15.799 6.5a1 1 0 0 0 1 1H21.5v9a2 2 0 0 1-1.796 1.99l-.204.01H9a2 2 0 0 1-1.99-1.796L7 16.5v-13a2 2 0 0 1 1.796-1.99L9 1.5h6.799z'
      />
      <path
        fill='currentColor'

        d='M17.549 1.66q.216.105.39.28l3.122 3.12a1.5 1.5 0 0 1 .39.69H17.55z'
      />
    </svg>
  );
};

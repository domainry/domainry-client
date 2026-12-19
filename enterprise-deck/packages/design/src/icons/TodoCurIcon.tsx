import React from 'react';

export interface TodoCurIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TodoCurIcon: React.FC<TodoCurIconProps> = ({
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

        d='M12 6.433a1 1 0 0 1 1.577-.817l7.292 5.16a1.5 1.5 0 0 1 0 2.448l-7.292 5.16A1 1 0 0 1 12 17.568V14.8H9a.8.8 0 0 1-.8-.8v-4a.8.8 0 0 1 .8-.8h3V6.433ZM4 9.2a.8.8 0 0 1 .8.8v4a.8.8 0 0 1-1.6 0v-4a.8.8 0 0 1 .8-.8Zm2.5 0a.8.8 0 0 1 .8.8v4a.8.8 0 0 1-1.6 0v-4a.8.8 0 0 1 .8-.8Z'
      />
    </svg>
  );
};

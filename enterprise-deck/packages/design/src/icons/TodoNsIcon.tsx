import React from 'react';

export interface TodoNsIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TodoNsIcon: React.FC<TodoNsIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M12 18.9a.8.8 0 0 1 .8.8v1.5a.8.8 0 0 1-1.6 0v-1.5a.8.8 0 0 1 .8-.8Zm-4.542-.631a.8.8 0 1 1 1.385.8l-.75 1.298a.8.8 0 1 1-1.385-.8l.75-1.298Zm7.992-.293a.8.8 0 0 1 1.093.293l.75 1.298a.8.8 0 0 1-1.386.8l-.75-1.299a.8.8 0 0 1 .293-1.092ZM4.932 15.157a.8.8 0 0 1 .8 1.386l-1.3.75a.8.8 0 0 1-.8-1.386l1.3-.75Zm13.045.293a.8.8 0 0 1 1.092-.293l1.3.75a.8.8 0 0 1-.8 1.386l-1.3-.75a.8.8 0 0 1-.292-1.093ZM4.3 11.2a.8.8 0 1 1 0 1.6H2.8a.8.8 0 1 1 0-1.6h1.5Zm16.9 0a.8.8 0 1 1 0 1.6h-1.5a.8.8 0 1 1 0-1.6h1.5ZM3.34 7a.8.8 0 0 1 1.093-.293l1.298.75a.8.8 0 0 1-.8 1.386l-1.298-.75A.8.8 0 0 1 3.34 7Zm16.228-.293a.8.8 0 0 1 .8 1.386l-1.3.75a.8.8 0 0 1-.8-1.386l1.3-.75Zm-3.661-3.074a.8.8 0 0 1 1.386.8l-.75 1.298a.8.8 0 0 1-1.386-.8l.75-1.298ZM7 3.34a.8.8 0 0 1 1.093.293l.75 1.299a.8.8 0 0 1-1.386.8l-.75-1.3A.8.8 0 0 1 7 3.34ZM12 2a.8.8 0 0 1 .8.8v1.5a.8.8 0 1 1-1.6 0V2.8A.8.8 0 0 1 12 2Z'
      />
    </svg>
  );
};

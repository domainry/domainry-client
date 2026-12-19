import React from 'react';

export interface WorkflowIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const WorkflowIcon: React.FC<WorkflowIconProps> = ({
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

        d='M19.4 14.8a1.2 1.2 0 0 0-1.2-1.2h-3.4a1.2 1.2 0 0 0-1.2 1.2v3.4a1.2 1.2 0 0 0 1.2 1.2h3.4a1.2 1.2 0 0 0 1.2-1.2zm-9-9a1.2 1.2 0 0 0-1.2-1.2H5.8a1.2 1.2 0 0 0-1.2 1.2v3.4a1.2 1.2 0 0 0 1.2 1.2h3.4a1.2 1.2 0 0 0 1.2-1.2zM12 9.2A2.8 2.8 0 0 1 9.2 12h-.9v1.5a2.2 2.2 0 0 0 2.2 2.2H12v-.9a2.8 2.8 0 0 1 2.8-2.8h3.4a2.8 2.8 0 0 1 2.8 2.8v3.4a2.8 2.8 0 0 1-2.8 2.8h-3.4a2.8 2.8 0 0 1-2.8-2.8v-.9h-1.5a3.8 3.8 0 0 1-3.8-3.8V12h-.9A2.8 2.8 0 0 1 3 9.2V5.8A2.8 2.8 0 0 1 5.8 3h3.4A2.8 2.8 0 0 1 12 5.8z'
      />
    </svg>
  );
};

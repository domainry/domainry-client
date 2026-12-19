import React from 'react';

export interface ProjectRulesIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const ProjectRulesIcon: React.FC<ProjectRulesIconProps> = ({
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
        d='M15.7 3A3.3 3.3 0 0 1 19 6.3v.552a3.8 3.8 0 0 1 2 3.348v3.5a.8.8 0 0 1-1.6 0v-3.5A2.2 2.2 0 0 0 17.2 8H6.8a2.2 2.2 0 0 0-2.2 2.2v7a2.2 2.2 0 0 0 2.2 2.2h4.4a.8.8 0 0 1 0 1.6H6.8A3.8 3.8 0 0 1 3 17.2v-7a3.8 3.8 0 0 1 2-3.348V6.3A3.3 3.3 0 0 1 8.3 3zM8.3 4.6a1.7 1.7 0 0 0-1.7 1.7v.105q.1-.005.2-.005h10.4q.1 0 .2.005V6.3a1.7 1.7 0 0 0-1.7-1.7z'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'

        d='M20.2 19.4a.8.8 0 0 1 0 1.6h-6a.8.8 0 0 1 0-1.6zM20.2 16.2a.8.8 0 0 1 0 1.6h-6a.8.8 0 1 1 0-1.6z'
      />
    </svg>
  );
};

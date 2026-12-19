import React from 'react';

export interface TemplateIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TemplateIcon: React.FC<TemplateIconProps> = ({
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
        d='M11 13a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2zm-7 1.75a.25.25 0 0 0-.25.25v5c0 .138.112.25.25.25h7a.25.25 0 0 0 .25-.25v-5a.25.25 0 0 0-.25-.25zM20 13a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2zm-3 1.75a.25.25 0 0 0-.25.25v5c0 .138.112.25.25.25h3a.25.25 0 0 0 .25-.25v-5a.25.25 0 0 0-.25-.25zM20 2a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM4 3.75a.25.25 0 0 0-.25.25v5c0 .138.112.25.25.25h16a.25.25 0 0 0 .25-.25V4a.25.25 0 0 0-.25-.25z'
        clipRule='evenodd'
      />
    </svg>
  );
};

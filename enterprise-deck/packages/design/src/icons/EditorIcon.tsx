import React from 'react';

export interface EditorIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const EditorIcon: React.FC<EditorIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M9.635 10.435a.8.8 0 1 1 1.13 1.13L9.332 13l1.435 1.435a.8.8 0 0 1-1.131 1.13l-2-2a.8.8 0 0 1 0-1.13zM13.234 10.435a.8.8 0 0 1 1.131 0l2 2a.8.8 0 0 1 0 1.13l-2 2a.8.8 0 1 1-1.13-1.13L14.668 13l-1.435-1.435a.8.8 0 0 1 0-1.13'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M14.857 2a3.8 3.8 0 0 1 2.687 1.113l1.343 1.342A3.8 3.8 0 0 1 20 7.143V18.2a3.8 3.8 0 0 1-3.8 3.8H7.8A3.8 3.8 0 0 1 4 18.2V5.8A3.8 3.8 0 0 1 7.8 2zM7.8 3.6a2.2 2.2 0 0 0-2.2 2.2v12.4a2.2 2.2 0 0 0 2.2 2.2h8.4a2.2 2.2 0 0 0 2.2-2.2V8.3h-.9a3.8 3.8 0 0 1-3.8-3.8v-.9zm7.5.9a2.2 2.2 0 0 0 2.2 2.2h.854a2.2 2.2 0 0 0-.598-1.113l-1.343-1.343a2.2 2.2 0 0 0-1.113-.6z'
        clipRule='evenodd'
      />
    </svg>
  );
};

import React from 'react';

export interface EditorDeckIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const EditorDeckIcon: React.FC<EditorDeckIconProps> = ({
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
        d='M9.502 11.177a.626.626 0 0 1 .894.024l.3.325c.227.247.22.63-.017.867l-1.371 1.369.088.089 1.264 1.26a.626.626 0 0 1 .001.883l-.352.356a.626.626 0 0 1-.885.002l-2.14-2.14a.626.626 0 0 1 .006-.89zM13.706 11.201a.625.625 0 0 1 .895-.024l2.211 2.144c.25.243.254.644.007.89l-2.14 2.14a.626.626 0 0 1-.885-.001l-.353-.356a.625.625 0 0 1 .001-.883l1.264-1.26.089-.09-1.371-1.368a.625.625 0 0 1-.018-.867z'
      />
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M15.729 1.508a1.5 1.5 0 0 1 .912.431l3.12 3.122a1.5 1.5 0 0 1 .44 1.06V20.5a2 2 0 0 1-1.796 1.99l-.204.01h-12.5a2 2 0 0 1-1.99-1.796l-.01-.204v-17a2 2 0 0 1 1.796-1.99l.204-.01h9.88zM5.7 3.25a.25.25 0 0 0-.25.25v17c0 .138.112.25.25.25h12.5a.25.25 0 0 0 .25-.25V7.375h-3a1.125 1.125 0 0 1-1.125-1.125v-3z'
        clipRule='evenodd'
      />
    </svg>
  );
};

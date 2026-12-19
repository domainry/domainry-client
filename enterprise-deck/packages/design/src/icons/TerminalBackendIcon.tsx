import React from 'react';

export interface TerminalBackendIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TerminalBackendIcon: React.FC<TerminalBackendIconProps> = ({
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
        d='M15.062 8a.94.94 0 0 1 .938.938v4.681c0 .26-.21.47-.47.47h-.938a.47.47 0 0 1-.47-.47v-2.414l-4.657 4.657a.47.47 0 0 1-.663 0l-.664-.664a.47.47 0 0 1 0-.663l4.657-4.657H10.38a.47.47 0 0 1-.47-.47V8.47c0-.26.21-.47.47-.47z'
      />
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M18.2 2a2 2 0 0 1 2 2v16l-.01.204A2 2 0 0 1 18.2 22H5.7l-.204-.01a2 2 0 0 1-1.785-1.786L3.7 20V4a2 2 0 0 1 1.795-1.99L5.7 2zM5.7 3.75a.25.25 0 0 0-.25.25v16c0 .138.112.25.25.25h12.5a.25.25 0 0 0 .25-.25V4a.25.25 0 0 0-.25-.25z'
        clipRule='evenodd'
      />
    </svg>
  );
};

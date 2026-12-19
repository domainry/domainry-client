import React from 'react';

export interface Document2IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Document2Icon: React.FC<Document2IconProps> = ({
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
        d='M16.857 2a3.8 3.8 0 0 1 2.687 1.113l1.343 1.342A3.8 3.8 0 0 1 22 7.143V15.2a3.8 3.8 0 0 1-3.8 3.8h-.285a3.8 3.8 0 0 1-3.715 3H5.8A3.8 3.8 0 0 1 2 18.2V9.8A3.8 3.8 0 0 1 5.8 6H7v-.2A3.8 3.8 0 0 1 10.8 2zM5.8 7.6a2.2 2.2 0 0 0-2.2 2.2v8.4a2.2 2.2 0 0 0 2.2 2.2h8.4c.933 0 1.727-.581 2.047-1.4H10.8A3.8 3.8 0 0 1 7 15.2V7.6zm5-4a2.2 2.2 0 0 0-2.2 2.2v9.4a2.2 2.2 0 0 0 2.2 2.2h7.4a2.2 2.2 0 0 0 2.2-2.2V8.3h-.9a3.8 3.8 0 0 1-3.8-3.8v-.9zm6.5.9a2.2 2.2 0 0 0 2.2 2.2h.854a2.2 2.2 0 0 0-.598-1.113l-1.343-1.343a2.2 2.2 0 0 0-1.113-.6z'
        clipRule='evenodd'
      />
    </svg>
  );
};

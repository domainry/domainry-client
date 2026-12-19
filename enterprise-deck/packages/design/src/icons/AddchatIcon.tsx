import React from 'react';

export interface AddchatIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const AddchatIcon: React.FC<AddchatIconProps> = ({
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
        d='M20.5 1.88a2.375 2.375 0 0 1 2.375 2.375v13.5A2.375 2.375 0 0 1 20.5 20.13H7.483L2.91 22.743a.5.5 0 0 1-.378.049l-1.036-.277a.5.5 0 0 1-.37-.483V4.255A2.375 2.375 0 0 1 3.5 1.88zm-17 1.75a.625.625 0 0 0-.625.625L2.88 18.38H20.5c.345 0 .625-.28.625-.625v-13.5a.625.625 0 0 0-.625-.625zM14.992 7a.91.91 0 0 1 .908.91v4.53c0 .25-.203.453-.454.454h-.909a.454.454 0 0 1-.454-.454v-2.338l-4.508 4.51a.455.455 0 0 1-.642 0l-.644-.643a.456.456 0 0 1 0-.644l4.509-4.508H10.46a.454.454 0 0 1-.454-.454v-.909c0-.25.203-.454.454-.454z'
      />
    </svg>
  );
};

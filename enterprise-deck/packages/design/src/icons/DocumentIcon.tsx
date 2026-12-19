import React from 'react';

export interface DocumentIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DocumentIcon: React.FC<DocumentIconProps> = ({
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
        d='M12.5 15.2002C12.9418 15.2002 13.2998 15.5582 13.2998 16C13.2998 16.4418 12.9418 16.7998 12.5 16.7998H8.5C8.05817 16.7998 7.7002 16.4418 7.7002 16C7.7002 15.5582 8.05817 15.2002 8.5 15.2002H12.5Z'
        fill='currentColor'

      />
      <path
        d='M15.5 11.2002C15.9418 11.2002 16.2998 11.5582 16.2998 12C16.2998 12.4418 15.9418 12.7998 15.5 12.7998H8.5C8.05817 12.7998 7.7002 12.4418 7.7002 12C7.7002 11.5582 8.05817 11.2002 8.5 11.2002H15.5Z'
        fill='currentColor'

      />
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M16.2002 2C18.2986 2.00021 19.9999 3.70134 20 5.7998V18.2002C19.9998 20.2986 18.2986 21.9998 16.2002 22H7.7998C5.70125 22 4.00021 20.2987 4 18.2002V5.7998C4.0001 3.70121 5.70118 2 7.7998 2H16.2002ZM7.7998 3.59961C6.58484 3.59961 5.59971 4.58486 5.59961 5.7998V18.2002C5.59982 19.415 6.58491 20.3994 7.7998 20.3994H16.2002C17.4149 20.3992 18.3992 19.4149 18.3994 18.2002V5.7998C18.3993 4.58499 17.415 3.59982 16.2002 3.59961H7.7998Z'
        fill='currentColor'

      />
    </svg>
  );
};

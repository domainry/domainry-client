import React from 'react';

export interface TagsFullIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TagsFullIcon: React.FC<TagsFullIconProps> = ({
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
        d='M17.857 2.8a3.344 3.344 0 0 1 3.344 3.343v5.333c0 .886-.353 1.736-.98 2.363l-6.381 6.382a3.343 3.343 0 0 1-4.728 0L3.78 14.889a3.343 3.343 0 0 1 0-4.728l6.382-6.382a3.35 3.35 0 0 1 2.364-.979zM15.63 6.6a1.773 1.773 0 1 0 0 3.546 1.773 1.773 0 0 0 0-3.546'
        clipRule='evenodd'
      />
    </svg>
  );
};

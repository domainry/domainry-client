import React from 'react';

export interface Folder2IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const Folder2Icon: React.FC<Folder2IconProps> = ({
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
        d='M18.2002 15.2002C18.642 15.2002 19 15.5582 19 16C19 16.4418 18.642 16.7998 18.2002 16.7998H5.7998C5.35817 16.7996 5 16.4417 5 16C5 15.5583 5.35817 15.2004 5.7998 15.2002H18.2002Z'
        fill='currentColor'

      />
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M8.9209 3C10.0308 3.00015 11.0864 3.48782 11.8076 4.3291C12.2262 4.81734 12.8392 5.0996 13.4805 5.09961H18.2012C20.2992 5.10014 22.0006 6.80135 22.001 8.89941V16.7998C22.0009 18.8981 20.2994 20.5991 18.2012 20.5996H5.80078C3.70212 20.5996 2.00003 18.8985 2 16.7998V6.7998C2.00013 4.70124 3.70218 3 5.80078 3H8.9209ZM5.80078 4.59961C4.58584 4.59961 3.60072 5.58489 3.60059 6.7998V16.7998C3.60061 18.0148 4.58577 19 5.80078 19H18.2012C19.4157 18.9995 20.4004 18.0145 20.4004 16.7998V8.89941C20.4 7.68501 19.4155 6.70072 18.2012 6.7002H13.4805C12.3703 6.70019 11.3151 6.2116 10.5938 5.37012C10.1753 4.88194 9.56205 4.59976 8.9209 4.59961H5.80078Z'
        fill='currentColor'

      />
    </svg>
  );
};

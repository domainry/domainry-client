import React from 'react';

export interface TimeLineIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const TimeLineIcon: React.FC<TimeLineIconProps> = ({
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
        d='M12 6.2002C12.4418 6.2002 12.7998 6.55817 12.7998 7V11.1719C12.7999 11.49 12.9264 11.7955 13.1514 12.0205L15.5186 14.3877C15.831 14.7001 15.831 15.2061 15.5186 15.5186C15.2061 15.831 14.7001 15.831 14.3877 15.5186L12.0205 13.1514C11.4955 12.6263 11.2003 11.9144 11.2002 11.1719V7C11.2002 6.55817 11.5582 6.2002 12 6.2002Z'
        fill='currentColor'

      />
      <path
        fillRule='evenodd'
        clipRule='evenodd'
        d='M12 2C17.5227 2.00011 21.9999 6.4773 22 12C21.9999 17.5227 17.5227 21.9999 12 22C6.47722 22 2.00011 17.5228 2 12C2.0001 6.47724 6.47721 2 12 2ZM12 3.59961C7.36087 3.59961 3.59971 7.36089 3.59961 12C3.59971 16.6391 7.36087 20.3994 12 20.3994C16.639 20.3993 20.3993 16.639 20.3994 12C20.3993 7.36096 16.639 3.59971 12 3.59961Z'
        fill='currentColor'

      />
    </svg>
  );
};

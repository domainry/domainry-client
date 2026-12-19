import React from 'react';

export interface DeleteKeyIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DeleteKeyIcon: React.FC<DeleteKeyIconProps> = ({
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
        d='M15.725 8.635a.46.46 0 0 1 .651 0l.49.489a.46.46 0 0 1 0 .651L14.64 12l2.225 2.225a.46.46 0 0 1 0 .651l-.489.49a.46.46 0 0 1-.651 0L13.5 13.14l-2.225 2.224a.46.46 0 0 1-.651 0l-.49-.489a.46.46 0 0 1 0-.651L12.36 12l-2.224-2.225a.46.46 0 0 1 0-.651l.489-.49c.18-.179.472-.179.651 0L13.5 10.86z'
      />
      <path
        fill='currentColor'
        fillRule='evenodd'
        d='M21.875 17.875a1 1 0 0 1-1 1h-12.6a1.5 1.5 0 0 1-1.106-.486l-5.236-5.713a1 1 0 0 1 0-1.352l5.236-5.713a1.5 1.5 0 0 1 1.106-.486h12.6a1 1 0 0 1 1 1zM3.685 12l4.699 5.125h11.741V6.875H8.384z'
        clipRule='evenodd'
      />
    </svg>
  );
};

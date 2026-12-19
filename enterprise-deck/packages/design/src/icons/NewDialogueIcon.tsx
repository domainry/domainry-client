import React from 'react';

export interface NewDialogueIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const NewDialogueIcon: React.FC<NewDialogueIconProps> = ({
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

        d='M12 8.2a.8.8 0 0 1 .8.8v2.2H15a.8.8 0 1 1 0 1.6h-2.2V15a.8.8 0 1 1-1.6 0v-2.2H9a.8.8 0 1 1 0-1.6h2.2V9a.8.8 0 0 1 .8-.8'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M17.2 3A3.8 3.8 0 0 1 21 6.8v10.4a3.8 3.8 0 0 1-3.8 3.8H6.8A3.8 3.8 0 0 1 3 17.2V6.8A3.8 3.8 0 0 1 6.8 3zM6.8 4.6a2.2 2.2 0 0 0-2.2 2.2v10.4a2.2 2.2 0 0 0 2.2 2.2h10.4a2.2 2.2 0 0 0 2.2-2.2V6.8a2.2 2.2 0 0 0-2.2-2.2z'
        clipRule='evenodd'
      />
    </svg>
  );
};

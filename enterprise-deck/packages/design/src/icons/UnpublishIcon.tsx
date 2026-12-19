import React from 'react';

export interface UnpublishIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const UnpublishIcon: React.FC<UnpublishIconProps> = ({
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
        d='M5.834 2.235a.8.8 0 0 1 1.131 0l14.8 14.8a.8.8 0 1 1-1.131 1.13l-2.152-2.152-1.342 4.322c-.597 1.922-3.2 2.204-4.195.456l-3.532-6.205-6.204-3.53c-1.748-.996-1.466-3.599.455-4.196l4.32-1.344-2.15-2.15a.8.8 0 0 1 0-1.131m5.162 11.898L14.336 20a.7.7 0 0 0 1.276-.14l1.592-5.124L13.8 11.33zM4.14 8.387A.7.7 0 0 0 4 9.665l5.865 3.337 2.802-2.803-3.404-3.405z'
        clipRule='evenodd'
      />
      <path
        fill='currentColor'
        d='M19.038 2.083c1.769-.55 3.428 1.11 2.88 2.878l-2.042 6.567a.8.8 0 0 1-1.527-.475l1.924-6.196-3.797 3.798a.8.8 0 0 1-1.132-1.131l3.799-3.8-6.196 1.927a.8.8 0 0 1-.475-1.528z'
      />
    </svg>
  );
};

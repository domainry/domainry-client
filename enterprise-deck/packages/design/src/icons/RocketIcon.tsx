import React from 'react';

export interface RocketIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const RocketIcon: React.FC<RocketIconProps> = ({ size = 24, className = '', ...props }) => {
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

        d='M16.312 7.688a1.52 1.52 0 1 1-2.15 2.15 1.52 1.52 0 0 1 2.15-2.15'
      />
      <path
        fill='currentColor'

        fillRule='evenodd'
        d='M20.282 2.732c.493.108.878.493.986.986l.019.107.043.363a12.95 12.95 0 0 1-5.769 12.187c.021 1.484-.403 3.02-1.386 4.466-.55.809-1.676.691-2.15-.04l-1.537-2.38a3.68 3.68 0 0 1-3.568 2.497l-2.01-.034a1.826 1.826 0 0 1-1.794-1.793l-.034-2.011a3.68 3.68 0 0 1 2.497-3.569L3.2 11.974c-.73-.473-.849-1.599-.04-2.149l.281-.183c1.363-.853 2.796-1.224 4.184-1.205a13 13 0 0 1 1.664-2.04 12.95 12.95 0 0 1 10.887-3.684zM8.82 18.209a4.34 4.34 0 0 1-3.03-3.026 2.06 2.06 0 0 0-1.085 1.87l.034 2.01c.002.109.09.197.199.199l2.01.034A2.06 2.06 0 0 0 8.82 18.21m10.89-13.918c-3.308-.364-6.74.72-9.274 3.253a11.4 11.4 0 0 0-1.53 1.897c-.264.41-.721.636-1.189.62-1.039-.035-2.132.209-3.206.829l2.305 1.492.134.101c.249.221.38.54.37.865l-.018.163-.027.178a2.72 2.72 0 0 0 3.214 3.01l.163-.018c.324-.011.644.12.865.37l.102.133 1.491 2.305c.62-1.074.865-2.167.829-3.206-.016-.468.21-.925.62-1.189l.25-.165a11.4 11.4 0 0 0 1.648-1.364 11.33 11.33 0 0 0 3.253-9.274'
        clipRule='evenodd'
      />
    </svg>
  );
};

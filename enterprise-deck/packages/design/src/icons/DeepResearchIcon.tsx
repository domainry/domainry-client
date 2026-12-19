import React from 'react';

export interface DeepResearchIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const DeepResearchIcon: React.FC<DeepResearchIconProps> = ({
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
        d='M17.507 2.68a2.35 2.35 0 0 1 2.876 1.659l1.337 4.975a2.346 2.346 0 0 1-1.662 2.874l-.998.267a2.35 2.35 0 0 1-2.171-.518l-1.096.204a3.796 3.796 0 0 1-2.993 3.573V19.2H15a.8.8 0 0 1 0 1.6H9a.8.8 0 0 1 0-1.6h2.2v-3.488a3.8 3.8 0 0 1-2.688-2.21l-3.569.667c-.94.175-1.858-.401-2.106-1.325l-.574-2.138a1.83 1.83 0 0 1 1.162-2.2l11.462-4.029c.24-.725.83-1.318 1.623-1.53zm-7.354 10.515a2.199 2.199 0 0 0 4.001-.748zm-6.198-3.18a.23.23 0 0 0-.148.276l.575 2.137c.03.116.147.19.268.168l2.281-.426-.785-2.925zm3.704-1.302.85 3.162 7.585-1.416-1.156-4.304zm11.179-3.96a.75.75 0 0 0-.918-.527l-.997.267a.745.745 0 0 0-.53.912l1.336 4.977.024.072a.75.75 0 0 0 .894.455l.997-.267a.746.746 0 0 0 .53-.913z'
        clipRule='evenodd'
      />
    </svg>
  );
};

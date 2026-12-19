import React from 'react';

export interface CoderIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CoderIcon: React.FC<CoderIconProps> = ({ size = 24, className = '', ...props }) => {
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
        d='M12.9171 3.83396C13.009 3.40182 13.4342 3.12598 13.8664 3.21775C14.2983 3.30965 14.5742 3.73397 14.4826 4.16599L11.0822 20.166C10.9903 20.5981 10.566 20.8739 10.1339 20.7822C9.70189 20.6903 9.42603 20.266 9.51772 19.834L12.9171 3.83396Z'
        fill='currentColor'

      />
      <path
        d='M6.18765 6.06052C6.49992 5.74825 7.00703 5.74756 7.31948 6.05955C7.63178 6.37185 7.63154 6.87894 7.31948 7.19138L2.51089 12L7.31948 16.8086C7.63155 17.121 7.63178 17.6281 7.31948 17.9404C7.00703 18.2524 6.49993 18.2517 6.18765 17.9394L1.16811 12.9189C0.660432 12.4112 0.660434 11.5887 1.16811 11.081L6.18765 6.06052Z'
        fill='currentColor'

      />
      <path
        d='M16.6779 6.05955C16.9903 5.74736 17.4974 5.74828 17.8097 6.06052L22.8302 11.081C23.3376 11.5887 23.3376 12.4113 22.8302 12.9189L17.8097 17.9394C17.4974 18.2517 16.9903 18.2526 16.6779 17.9404C16.3655 17.628 16.3665 17.121 16.6789 16.8086L21.4865 12L16.6789 7.19138C16.3665 6.87896 16.3655 6.37193 16.6779 6.05955Z'
        fill='currentColor'

      />
    </svg>
  );
};

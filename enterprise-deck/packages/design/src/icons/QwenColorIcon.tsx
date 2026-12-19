import React from 'react';

export interface QwenColorIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const QwenColorIcon: React.FC<QwenColorIconProps> = ({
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
      <g fill='#605bec' clipPath='url(#qwen-color-clip0_10918_13510)'>
        <path
          fillRule='evenodd'
          d='M12.113.5a.55.55 0 0 1 .474.274l1.422 2.464-.006.002 6.015-.002a.55.55 0 0 1 .474.274l1.58 2.737a.55.55 0 0 1 0 .548L20.65 9.26l-.004.001.003.001v.001l3.003 5.2a.54.54 0 0 1 0 .549l-1.58 2.737a.55.55 0 0 1-.475.274h-2.845l.002-.01-3.006 5.214a.55.55 0 0 1-.474.273h-3.162a.55.55 0 0 1-.474-.273l-1.422-2.465v-.002h-.002l.001.002H4.21a.54.54 0 0 1-.474-.275l-1.58-2.737a.55.55 0 0 1 0-.548l1.422-2.464.007.007-3.01-5.21a.55.55 0 0 1 0-.548l1.58-2.738a.55.55 0 0 1 .474-.273h2.845l.002.001v-.002h-.002L8.477.774A.54.54 0 0 1 8.95.5zM5.78 6.561l-3.16.006L8.983 17.48l-3.158.013-1.563 2.735 6.308-.025.288-.505-.287.503-.63.003 1.879-3.287zl.313-.548 1.908 3.273 11.907-.05h.08l.317.545-3.788.016-5.949 10.406 1.585 2.733 6.27-10.965 1.59 2.728 3.15-.014-3.175-5.45 1.574-2.738-12.63.051 1.566-2.74-1.587-2.722z'
          clipRule='evenodd'
        />
        <path d='M3.577 14.738' />
      </g>
      <defs>
        <clipPath id='qwen-color-clip0_10918_13510'>
          <path fill='#fff' d='M0 0h24v24H0z' />
        </clipPath>
      </defs>
    </svg>
  );
};

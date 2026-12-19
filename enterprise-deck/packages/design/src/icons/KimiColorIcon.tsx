import React from 'react';

export interface KimiColorIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const KimiColorIcon: React.FC<KimiColorIconProps> = ({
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
      <g fill='#000' clipPath='url(#kimi-color-clip0_336_252)'>
        <path d='M21.8.5c1.213 0 2.2.987 2.2 2.2s-.987 2.2-2.2 2.2h-1.944a.255.255 0 0 1-.256-.256V2.7c0-1.213.986-2.2 2.2-2.2M11.166 11.946l7.331-6.576c.14-.126.061-.37-.121-.37h-3.949s-.087.016-.121.047l-7.897 7.087c-.122.11-.304.016-.304-.165V5.212c0-.118-.087-.212-.192-.212H3.191C3.087 5 3 5.094 3 5.212v14.576c0 .118.087.212.191.212h2.722c.105 0 .192-.094.192-.212v-2.974c0-.063.026-.125.07-.165l2.452-2.194a.17.17 0 0 1 .208-.024l6.549 4.358a8.25 8.25 0 0 0 3.487 1.172c.105.008.2-.087.2-.213v-2.8c0-.11-.07-.197-.165-.204a5.4 5.4 0 0 1-2.043-.74l-5.67-3.712c-.123-.071-.131-.252-.027-.347' />
      </g>
      <defs>
        <clipPath id='kimi-color-clip0_336_252'>
          <path fill='#fff' d='M0 0h24v24H0z' />
        </clipPath>
      </defs>
    </svg>
  );
};

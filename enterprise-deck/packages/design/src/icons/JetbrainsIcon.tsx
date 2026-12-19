import React from 'react';

export interface JetbrainsIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const JetbrainsIcon: React.FC<JetbrainsIconProps> = ({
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
      viewBox='0 0 14 14'
      {...props}
    >
      <g clipPath='url(#jetbrains-clip0_9165_15596)'>
        <path
          fill='currentColor'
          d='M14 14H0V0h14zM1.23 11.321v1.066h5.33V11.32zm2.944-9.518v4c-.01.242-.107.8-.784.8-.627 0-1-.475-1.011-.49l-.932.683c.034.046.725.963 1.943.963 1.393 0 1.924-1.153 1.94-1.939V1.803zM7.006 1.8h-.07v.325q.013 2.664 0 5.33v.291h3.109c.329-.001.65-.08.945-.22.563-.265.882-.696.871-1.344-.012-.698-.343-1.18-1.026-1.483.114-.085.17-.122.22-.165.525-.446.694-1.14.443-1.811-.23-.617-.698-.918-1.429-.918-.935 0-1.87.005-2.806-.005h-.104l-.106-.001zm2.238 3.495c.19 0 .38-.007.568 0 .393.012.63.244.643.628.012.355-.208.628-.581.65H8.325V5.295zv-.001l.284-.003zm.228-2.32q.095-.001.19.004.564.042.571.596c.007.366-.175.594-.548.622-.34.025-.997.014-1.084.013h-.28l.002-.264v-.16l-.002-.278v-.53h.815c.002 0 .09-.003.198-.003z'
        />
      </g>
      <defs>
        <clipPath id='jetbrains-clip0_9165_15596'>
          <path fill='currentColor' d='M0 0h14v14H0z' />
        </clipPath>
      </defs>
    </svg>
  );
};

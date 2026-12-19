import React from 'react';

export interface GeminiColorIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const GeminiColorIcon: React.FC<GeminiColorIconProps> = ({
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
      <g clipPath='url(#gemini-color-clip0_336_251)'>
        <path
          fill='#3186ff'
          d='M20.618 10.833a14.2 14.2 0 0 1-4.45-3.001 14.1 14.1 0 0 1-3.679-6.453.503.503 0 0 0-.975 0c-.63 2.44-1.9 4.668-3.68 6.453a14.2 14.2 0 0 1-4.45 3q-.976.42-2.002.679a.502.502 0 0 0 0 .975q1.025.258 2.002.677a14.2 14.2 0 0 1 4.45 3.001 14.1 14.1 0 0 1 3.68 6.454.502.502 0 0 0 .975 0 13 13 0 0 1 .677-2.003 14.15 14.15 0 0 1 3.001-4.45 14.1 14.1 0 0 1 6.454-3.679.504.504 0 0 0 0-.975 13 13 0 0 1-2.003-.678'
        />
        <path
          fill='url(#gemini-color-paint0_linear_336_251)'
          d='M20.618 10.833a14.2 14.2 0 0 1-4.45-3.001 14.1 14.1 0 0 1-3.679-6.453.503.503 0 0 0-.975 0c-.63 2.44-1.9 4.668-3.68 6.453a14.2 14.2 0 0 1-4.45 3q-.976.42-2.002.679a.502.502 0 0 0 0 .975q1.025.258 2.002.677a14.2 14.2 0 0 1 4.45 3.001 14.1 14.1 0 0 1 3.68 6.454.502.502 0 0 0 .975 0 13 13 0 0 1 .677-2.003 14.15 14.15 0 0 1 3.001-4.45 14.1 14.1 0 0 1 6.454-3.679.504.504 0 0 0 0-.975 13 13 0 0 1-2.003-.678'
        />
        <path
          fill='url(#gemini-color-paint1_linear_336_251)'
          d='M20.618 10.833a14.2 14.2 0 0 1-4.45-3.001 14.1 14.1 0 0 1-3.679-6.453.503.503 0 0 0-.975 0c-.63 2.44-1.9 4.668-3.68 6.453a14.2 14.2 0 0 1-4.45 3q-.976.42-2.002.679a.502.502 0 0 0 0 .975q1.025.258 2.002.677a14.2 14.2 0 0 1 4.45 3.001 14.1 14.1 0 0 1 3.68 6.454.502.502 0 0 0 .975 0 13 13 0 0 1 .677-2.003 14.15 14.15 0 0 1 3.001-4.45 14.1 14.1 0 0 1 6.454-3.679.504.504 0 0 0 0-.975 13 13 0 0 1-2.003-.678'
        />
        <path
          fill='url(#gemini-color-paint2_linear_336_251)'
          d='M20.618 10.833a14.2 14.2 0 0 1-4.45-3.001 14.1 14.1 0 0 1-3.679-6.453.503.503 0 0 0-.975 0c-.63 2.44-1.9 4.668-3.68 6.453a14.2 14.2 0 0 1-4.45 3q-.976.42-2.002.679a.502.502 0 0 0 0 .975q1.025.258 2.002.677a14.2 14.2 0 0 1 4.45 3.001 14.1 14.1 0 0 1 3.68 6.454.502.502 0 0 0 .975 0 13 13 0 0 1 .677-2.003 14.15 14.15 0 0 1 3.001-4.45 14.1 14.1 0 0 1 6.454-3.679.504.504 0 0 0 0-.975 13 13 0 0 1-2.003-.678'
        />
      </g>
      <defs>
        <linearGradient
          id='gemini-color-paint0_linear_336_251'
          x1='7.001'
          x2='11.001'
          y1='15.498'
          y2='11.998'
          gradientUnits='userSpaceOnUse'
        >
          <stop stopColor='#08b962' />
          <stop offset='1' stopColor='#08b962' stopOpacity='0' />
        </linearGradient>
        <linearGradient
          id='gemini-color-paint1_linear_336_251'
          x1='8.001'
          x2='11.501'
          y1='5.497'
          y2='10.998'
          gradientUnits='userSpaceOnUse'
        >
          <stop stopColor='#f94543' />
          <stop offset='1' stopColor='#f94543' stopOpacity='0' />
        </linearGradient>
        <linearGradient
          id='gemini-color-paint2_linear_336_251'
          x1='3.5'
          x2='17.502'
          y1='13.498'
          y2='11.998'
          gradientUnits='userSpaceOnUse'
        >
          <stop stopColor='#fabc12' />
          <stop offset='.46' stopColor='#fabc12' stopOpacity='0' />
        </linearGradient>
        <clipPath id='gemini-color-clip0_336_251'>
          <path fill='#fff' d='M0 0h24v24H0z' />
        </clipPath>
      </defs>
    </svg>
  );
};

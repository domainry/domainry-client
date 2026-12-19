import React from 'react';

export interface CircleCloseIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
}

export const CircleCloseIcon: React.FC<CircleCloseIconProps> = ({
  size = 32,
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
      viewBox='0 0 52 52'
      {...props}
    >
      <foreignObject x='-20' y='-24' width='92' height='92'>
        <div
          style={{
            backdropFilter: 'blur(15px)',
            clipPath: 'url(#bgblur_0_circle_close_clip_path)',
            height: '100%',
            width: '100%',
          }}
        />
      </foreignObject>
      <g filter='url(#filter0_d_circle_close)' data-figma-bg-blur-radius='30'>
        <rect
          x='10'
          y='6'
          width='32'
          height='32'
          rx='16'
          fill='black'
          fillOpacity='0.35'
          shapeRendering='crispEdges'
        />
        <path
          d='M21.1737 16.754C21.2897 16.638 21.4778 16.638 21.5938 16.754L25.9998 21.16L30.4059 16.754C30.5219 16.638 30.71 16.638 30.826 16.754L31.2462 17.1742C31.3622 17.2902 31.3622 17.4783 31.2462 17.5943L26.8401 22.0003L31.2462 26.4063C31.3622 26.5224 31.3622 26.7105 31.2462 26.8265L30.826 27.2466C30.71 27.3627 30.5219 27.3627 30.4059 27.2466L25.9998 22.8406L21.5938 27.2466C21.4778 27.3627 21.2897 27.3627 21.1737 27.2466L20.7535 26.8265C20.6375 26.7105 20.6375 26.5224 20.7535 26.4063L25.1595 22.0003L20.7535 17.5943C20.6375 17.4783 20.6375 17.2902 20.7535 17.1742L21.1737 16.754Z'
          fill='white'
        />
      </g>
      <defs>
        <filter
          id='filter0_d_circle_close'
          x='-20'
          y='-24'
          width='92'
          height='92'
          filterUnits='userSpaceOnUse'
          colorInterpolationFilters='sRGB'
        >
          <feFlood floodOpacity='0' result='BackgroundImageFix' />
          <feColorMatrix
            in='SourceAlpha'
            type='matrix'
            values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
            result='hardAlpha'
          />
          <feOffset dy='4' />
          <feGaussianBlur stdDeviation='5' />
          <feComposite in2='hardAlpha' operator='out' />
          <feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.1 0' />
          <feBlend mode='normal' in2='BackgroundImageFix' result='effect1_dropShadow' />
          <feBlend mode='normal' in='SourceGraphic' in2='effect1_dropShadow' result='shape' />
        </filter>
        <clipPath id='bgblur_0_circle_close_clip_path' transform='translate(20 24)'>
          <rect x='10' y='6' width='32' height='32' rx='16' />
        </clipPath>
      </defs>
    </svg>
  );
};

import React from 'react';
import './AnimatedAvatar.css';

export type AvatarColor = 'green' | 'blue' | 'purple' | 'red' | 'yellow';

export const DEFAULT_AVATAR_COLOR: AvatarColor = 'green';

const AVATAR_COLORS = ['green', 'blue', 'purple', 'red', 'yellow'] as const;

export function isAvatarColor(value: unknown): value is AvatarColor {
  return AVATAR_COLORS.includes(value as AvatarColor);
}

export function getRenderableAvatarColor(value: unknown): AvatarColor {
  return isAvatarColor(value) ? value : DEFAULT_AVATAR_COLOR;
}

interface AnimatedAvatarProps {
  color: AvatarColor;
  size?: number;
  className?: string;
  /** When false, CSS animations are paused to avoid continuous Layout/Paint.
   *  Useful for small or always-visible instances (e.g. floating entry). */
  animated?: boolean;
}

const SVG_STYLE = { overflow: 'visible' } as const;
const SVG_STYLE_PAUSED = { overflow: 'visible', animationPlayState: 'paused' } as const;

export const AnimatedAvatar: React.FC<AnimatedAvatarProps> = React.memo(
  ({ color, size = 48, className, animated = true }) => {
    const wrapStyle = animated ? undefined : SVG_STYLE_PAUSED;
    const wrapClass = animated ? className : `${className ?? ''} avatar-paused`;
    switch (color) {
      case 'green':
        return <GreenAvatar size={size} className={wrapClass} style={wrapStyle} />;
      case 'blue':
        return <BlueAvatar size={size} className={wrapClass} style={wrapStyle} />;
      case 'purple':
        return <PurpleAvatar size={size} className={wrapClass} style={wrapStyle} />;
      case 'red':
        return <RedAvatar size={size} className={wrapClass} style={wrapStyle} />;
      case 'yellow':
        return <YellowAvatar size={size} className={wrapClass} style={wrapStyle} />;
    }
  },
);

interface AvatarInnerProps {
  size: number;
  className?: string;
  style?: React.CSSProperties;
}

const GreenAvatar: React.FC<AvatarInnerProps> = React.memo(({ size, className, style }) => (
  <svg
    width={size}
    height={size}
    viewBox='0 0 70 70'
    fill='none'
    xmlns='http://www.w3.org/2000/svg'
    className={className}
    style={style ?? SVG_STYLE}
  >
    <path
      d='M24.1299 16.6046C9.87467 24.4355 13.2942 44.1779 16.341 53.0383C17.3713 56.034 22.5169 52.641 24.1299 51.2138C25.4204 50.0721 28.4911 50.7381 29.8651 51.2138C34.2262 52.7599 44.7049 54.2109 51.7305 47.6459C58.7561 41.0808 57.3049 29.9703 55.1359 24.9893C51.7271 17.1617 38.5075 8.7066 24.1299 16.6046Z'
      fill='#62D491'
    />
    <g className='avatar-green-face-features'>
      <path
        d='M39.1872 24.3516C39.986 26.3485 40.7688 30.3903 37.5098 30.582'
        stroke='black'
        strokeWidth='2.39632'
      />
      <path
        className='avatar-green-mouth'
        d='M24.3301 36.4135C29.5114 39.5798 41.8454 42.9896 49.731 31.2988'
        stroke='black'
      />
      <g className='avatar-green-eyes'>
        <rect
          className='avatar-green-eye-rect'
          x='30.3197'
          y='24.8295'
          width='2.87558'
          height='5.27189'
          rx='1.43779'
          fill='black'
          stroke='black'
          strokeWidth='0.479263'
        />
        <rect
          className='avatar-green-eye-rect'
          x='45.1791'
          y='23.8744'
          width='2.87558'
          height='5.27189'
          rx='1.43779'
          fill='black'
          stroke='black'
          strokeWidth='0.479263'
        />
      </g>
    </g>
    <path
      d='M24.1299 16.6046C9.87467 24.4355 13.2942 44.1779 16.341 53.0383C17.3713 56.034 22.5169 52.641 24.1299 51.2138C25.4204 50.0721 28.4911 50.7381 29.8651 51.2138C34.2262 52.7599 44.7049 54.2109 51.7305 47.6459C58.7561 41.0808 57.3049 29.9703 55.1359 24.9893C51.7271 17.1617 38.5075 8.7066 24.1299 16.6046Z'
      fill='none'
      stroke='white'
      strokeWidth='2.39632'
    />
  </svg>
));

const BlueAvatar: React.FC<AvatarInnerProps> = React.memo(({ size, className, style }) => (
  <svg
    width={size}
    height={size}
    viewBox='0 0 70 70'
    fill='none'
    xmlns='http://www.w3.org/2000/svg'
    className={className}
    style={style ?? SVG_STYLE}
  >
    <path
      d='M24.6838 16.2498C10.5491 24.0145 13.9397 43.5899 16.9607 52.3754C17.9823 55.3457 23.0844 51.9814 24.6838 50.5663C25.9633 49.4342 29.0081 50.0946 30.3705 50.5663C34.6947 52.0993 45.0848 53.538 52.051 47.0285C59.0172 40.519 57.5783 29.5024 55.4275 24.5636C52.0476 16.8021 38.9398 8.41853 24.6838 16.2498Z'
      fill='#8EC0F1'
    />
    <g className='avatar-blue-face-features'>
      <path
        d='M39.2689 21.5758C40.3061 23.4391 41.5852 27.3156 38.4041 27.9148'
        stroke='black'
        strokeWidth='2.37605'
      />
      <path
        className='avatar-blue-mouth'
        d='M29.291 35.4155L48.2994 30.3223'
        stroke='black'
        strokeWidth='2.37605'
      />
      <g className='avatar-blue-eyes'>
        <rect
          className='avatar-blue-squint'
          x='31.7991'
          y='23.1645'
          width='2.85126'
          height='5.22731'
          rx='1.42563'
          fill='black'
          stroke='black'
          strokeWidth='0.47521'
        />
        <rect
          className='avatar-blue-squint'
          x='43.9143'
          y='20.35'
          width='2.85126'
          height='5.22731'
          rx='1.42563'
          fill='black'
          stroke='black'
          strokeWidth='0.47521'
        />
      </g>
    </g>
    <path
      d='M24.6838 16.2498C10.5491 24.0145 13.9397 43.5899 16.9607 52.3754C17.9823 55.3457 23.0844 51.9814 24.6838 50.5663C25.9633 49.4342 29.0081 50.0946 30.3705 50.5663C34.6947 52.0993 45.0848 53.538 52.051 47.0285C59.0172 40.519 57.5783 29.5024 55.4275 24.5636C52.0476 16.8021 38.9398 8.41853 24.6838 16.2498Z'
      fill='none'
      stroke='white'
      strokeWidth='2.376'
    />
    <g className='avatar-blue-hand'>
      <path
        d='M45.4709 54.4159L29.2147 56.9228C27.87 57.1302 26.6262 56.1683 26.4887 54.8147L26.0407 50.405C26.0282 50.2827 25.9795 50.1669 25.9008 50.0724L25.0473 49.0484C23.2845 46.9334 23.5185 43.801 25.5759 41.9713C27.3251 40.4157 29.9087 40.2504 31.8419 41.5705L35.4931 44.0637C35.7896 44.2662 36.1705 44.2987 36.4971 44.1495L46.7212 39.4775C49.1657 38.3605 52.0488 39.4984 53.0715 41.9839C53.8757 43.9384 53.2879 46.1893 51.6307 47.5012L47.885 50.4663C47.6322 50.6664 47.4848 50.9711 47.4848 51.2935V52.0676C47.4848 53.2401 46.6296 54.2372 45.4709 54.4159Z'
        fill='#8EC0F1'
        stroke='white'
        strokeWidth='2.37605'
      />
      <path
        d='M44.861 52.3155L30.1871 54.5952C28.7467 54.819 27.4463 53.705 27.4463 52.2473V49.0608C27.4463 48.928 27.3906 48.8013 27.2929 48.7113L26.4753 47.959C24.7866 46.405 24.7717 43.7444 26.4429 42.1716C27.8191 40.8765 29.9196 40.7366 31.4554 41.8378L35.5169 44.75C35.8027 44.9549 36.1779 44.9862 36.4936 44.8314L46.5045 39.924C48.2705 39.0582 50.4054 39.7011 51.3998 41.3981C52.3464 43.0134 51.9592 45.0792 50.4918 46.2421L46.8903 49.0964C46.6841 49.2598 46.5639 49.5085 46.5639 49.7716V50.3276C46.5639 51.3195 45.8411 52.1633 44.861 52.3155Z'
        fill='#8EC0F1'
        stroke='black'
        strokeWidth='2.37605'
      />
      <path d='M40.4623 42.8672L31.8223 47.1872' stroke='black' strokeWidth='2.376' />
    </g>
  </svg>
));

const PurpleAvatar: React.FC<AvatarInnerProps> = React.memo(({ size, className, style }) => (
  <svg
    width={size}
    height={size}
    viewBox='0 0 70 70'
    fill='none'
    xmlns='http://www.w3.org/2000/svg'
    className={className}
    style={style ?? SVG_STYLE}
  >
    <path
      d='M25.4666 18.6029C11.8645 26.075 15.1273 44.9127 18.0346 53.3672C19.0177 56.2256 23.9275 52.9881 25.4666 51.6263C26.698 50.5369 29.6279 51.1724 30.939 51.6263C35.1003 53.1016 45.0989 54.486 51.8026 48.2218C58.5063 41.9576 57.1216 31.3561 55.0519 26.6034C51.7993 19.1344 39.1854 11.0667 25.4666 18.6029Z'
      fill='#A98CF9'
      stroke='white'
      strokeWidth='2.28652'
    />
    <g className='avatar-purple-exclamation'>
      <path
        d='M23.0355 34.6512V23.2084C23.0355 19.9379 20.3843 17.2866 17.1138 17.2866C13.1956 17.2866 10.3576 21.0235 11.4093 24.7979L14.4807 35.8208C15.0058 37.7051 16.7221 39.0086 18.6782 39.0086C21.0847 39.0086 23.0355 37.0577 23.0355 34.6512Z'
        fill='#62D491'
        stroke='white'
        strokeWidth='2.28652'
      />
      <path
        d='M21.3193 35.262V23.7604C21.3193 21.4471 19.444 19.5718 17.1307 19.5718C14.3551 19.5718 12.3471 22.2225 13.0986 24.8944L16.2126 35.9665C16.5282 37.0886 17.5516 37.8639 18.7173 37.8639C20.1543 37.8639 21.3193 36.699 21.3193 35.262Z'
        fill='#A98CF9'
        stroke='black'
        strokeWidth='2.28652'
      />
      <rect
        x='17.3184'
        y='42.437'
        width='4.57304'
        height='4.57304'
        rx='2.28652'
        fill='#A98CF9'
        stroke='black'
        strokeWidth='2.28652'
      />
    </g>
    <g className='avatar-purple-features'>
      <circle
        cx='34.4731'
        cy='32.1474'
        r='5.7163'
        fill='#A98CF9'
        stroke='black'
        strokeWidth='2.28652'
      />
      <circle
        cx='53.9048'
        cy='32.1474'
        r='5.7163'
        fill='#A98CF9'
        stroke='black'
        strokeWidth='2.28652'
      />
      <path
        d='M44.2106 29.6687C44.7888 31.6377 45.1671 35.5477 42.0541 35.4353'
        stroke='black'
        strokeWidth='2.28652'
      />
      <path
        className='avatar-purple-pupil-r'
        d='M54.0195 30.0903C54.7772 30.0903 55.3916 30.7047 55.3916 31.4624V32.606C55.3914 33.3635 54.7771 33.978 54.0195 33.978C53.262 33.978 52.6476 33.3635 52.6475 32.606V31.4624C52.6475 30.7047 53.2618 30.0903 54.0195 30.0903Z'
        fill='black'
        stroke='black'
        strokeWidth='0.457304'
      />
      <path
        className='avatar-purple-pupil-l'
        d='M34.5801 30.0903C35.3378 30.0903 35.9521 30.7047 35.9521 31.4624V32.606C35.952 33.3635 35.3376 33.978 34.5801 33.978C33.8225 33.978 33.2082 33.3635 33.208 32.606V31.4624C33.208 30.7047 33.8224 30.0903 34.5801 30.0903Z'
        fill='black'
        stroke='black'
        strokeWidth='0.457304'
      />
    </g>
  </svg>
));

const RedAvatar: React.FC<AvatarInnerProps> = React.memo(({ size, className, style }) => (
  <svg
    width={size}
    height={size}
    viewBox='0 0 70 70'
    fill='none'
    xmlns='http://www.w3.org/2000/svg'
    className={className}
    style={style ?? SVG_STYLE}
  >
    <path
      d='M24.5899 17.5795C10.3731 25.3893 13.7834 45.0784 16.822 53.9149C17.8495 56.9025 22.9812 53.5187 24.5899 52.0953C25.8769 50.9567 28.9393 51.6209 30.3096 52.0953C34.659 53.6373 45.1094 55.0843 52.1161 48.537C59.1227 41.9897 57.6754 30.9091 55.5122 25.9416C52.1127 18.135 38.9287 9.70277 24.5899 17.5795Z'
      fill='#FB9E91'
    />
    <g className='avatar-red-face-features'>
      <path
        d='M39.766 29.1453C40.3704 31.2033 40.7658 35.29 37.5121 35.1725'
        stroke='black'
        strokeWidth='2.38985'
      />
      <path
        className='avatar-red-mouth'
        d='M28.7616 40.4815L30.4624 41.6347C36.3876 45.6524 44.4374 44.1982 48.5825 38.3613'
        stroke='black'
        strokeWidth='2.38985'
      />
      <rect
        x='44.9958'
        y='29.5847'
        width='2.86782'
        height='5.25767'
        rx='1.43391'
        fill='black'
        stroke='black'
        strokeWidth='0.47797'
      />
      <rect
        className='avatar-red-left-eye'
        x='31.0007'
        y='29.6003'
        width='2.86782'
        height='5.25767'
        rx='1.43391'
        fill='black'
        stroke='black'
        strokeWidth='0.47797'
      />
    </g>
    <path
      d='M24.5899 17.5795C10.3731 25.3893 13.7834 45.0784 16.822 53.9149C17.8495 56.9025 22.9812 53.5187 24.5899 52.0953C25.8769 50.9567 28.9393 51.6209 30.3096 52.0953C34.659 53.6373 45.1094 55.0843 52.1161 48.537C59.1227 41.9897 57.6754 30.9091 55.5122 25.9416C52.1127 18.135 38.9287 9.70277 24.5899 17.5795Z'
      fill='none'
      stroke='white'
      strokeWidth='2.54232'
    />
    <g className='avatar-red-sunglasses'>
      <path
        d='M25.1965 14.3166L51.1143 14.1168C52.7903 14.1039 54.2582 15.294 53.9514 16.9417C53.517 19.2746 52.2297 21.7857 50.5872 22.6446C48.0518 23.9705 44.4384 22.0676 41.3727 20.0882C39.8575 19.1099 37.9181 19.4128 36.5622 20.602C34.835 22.1168 32.5605 23.3607 29.4193 22.952C25.3147 22.418 23.247 20.1069 22.326 17.7667C21.6128 15.9546 23.2492 14.3316 25.1965 14.3166Z'
        fill='black'
        stroke='white'
        strokeWidth='2.38985'
      />
    </g>
  </svg>
));

const YellowAvatar: React.FC<AvatarInnerProps> = React.memo(({ size, className, style }) => (
  <svg
    width={size}
    height={size}
    viewBox='0 0 70 70'
    fill='none'
    xmlns='http://www.w3.org/2000/svg'
    className={className}
    style={style ?? SVG_STYLE}
  >
    <g>
      <path
        d='M24.3683 17.4995C10.5323 25.1 13.8512 44.2617 16.8084 52.8615C17.8084 55.7691 22.8026 52.4759 24.3683 51.0907C25.6207 49.9825 28.6011 50.629 29.9347 51.0907C34.1676 52.5913 44.3381 53.9996 51.1571 47.6277C57.976 41.2557 56.5675 30.472 54.4622 25.6375C51.1537 18.0401 38.3229 9.83371 24.3683 17.4995Z'
        fill='#F9DE8C'
        stroke='white'
        strokeWidth='2.32584'
      />
      <g className='avatar-yellow-features'>
        <path
          d='M39.9479 25.265C40.5361 27.268 40.9209 31.2452 37.7544 31.1308'
          stroke='black'
          strokeWidth='2.32584'
        />
        <path
          className='avatar-yellow-mouth'
          d='M25.0379 34.5479L28.3964 36.306C35.8271 40.1959 44.9442 38.608 50.6223 32.4351'
          stroke='black'
          strokeWidth='2.32584'
        />
        <rect
          x='45.0382'
          y='25.6901'
          width='2.791'
          height='5.11684'
          rx='1.3955'
          fill='black'
          stroke='black'
          strokeWidth='0.465167'
        />
        <path
          className='avatar-yellow-eye-left'
          d='M 32.6281 27.3181 L 32.6281 28.2485 L 32.6281 29.1789'
        />
      </g>
    </g>
    <g className='avatar-yellow-hand'>
      <path
        d='M11.9507 29.732C11.9507 27.6674 13.6245 25.9937 15.6892 25.9937L15.9438 25.9937C17.8679 25.9937 19.4276 27.5534 19.4276 29.4775C19.4276 30.6698 20.3943 31.6364 21.5866 31.6364H22.7783C25.9326 31.6364 28.4897 34.1935 28.4897 37.3478V38.8003L28.4894 43.7936C28.4893 46.5643 26.2431 48.8104 23.4723 48.8104H16.9674C14.1965 48.8104 11.9503 46.5641 11.9503 43.7932L11.9507 29.732Z'
        fill='#F9DE8C'
        stroke='white'
        strokeWidth='2.2805'
      />
      <path
        d='M13.1973 29.883C13.1973 28.3832 14.413 27.1675 15.9128 27.1675C17.4125 27.1675 18.6282 28.3832 18.6282 29.883V30.5052C18.6282 31.6476 19.5543 32.5736 20.6967 32.5736H21.4673C24.1399 32.5736 26.3065 34.7403 26.3065 37.4129V38.7473V43.1171C26.3065 45.7718 24.1545 47.9238 21.4998 47.9238H18.004C15.3493 47.9238 13.1973 45.7718 13.1973 43.1171V29.883Z'
        stroke='black'
        strokeWidth='2.18488'
      />
      <path d='M27.3971 38.0918H21.3887' stroke='black' strokeWidth='2.18488' />
      <path d='M27.3971 42.2476H21.3887' stroke='black' strokeWidth='2.18488' />
    </g>
  </svg>
));

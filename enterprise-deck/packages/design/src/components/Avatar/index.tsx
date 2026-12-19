import { Avatar as HeroAvatar } from '@heroui/react';
import type { CSSProperties, ReactNode } from 'react';

const colorMap: Record<string, string> = {
  verdent: 'var(--color-colored-background-green1-v2)',
  'dark-green': 'var(--color-colored-background-green2-v2)',
  'light-green': 'var(--color-colored-background-gray1-v2)',
  'red-orange': 'var(--color-colored-background-red1-v2)',
  amber: 'var(--color-colored-background-yellow1-v2)',
  cyan: 'var(--color-colored-background-blue1-v2)',
  blue: 'var(--color-colored-background-blue2-v2)',
  pink: 'var(--color-colored-background-purple2-v2)',
  purple: 'var(--color-colored-background-purple1-v2)',
};

function resolveColor(color?: string): string | undefined {
  if (!color) return undefined;
  return colorMap[color] || color;
}

export interface AvatarProps {
  name?: string;
  src?: string;
  color?: string;
  size?: number;
  radius?: number;
  fontSize?: number;
  fallback?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

function getInitial(name: string): string {
  return name.charAt(0).toUpperCase();
}

export function Avatar({
  name,
  src,
  color,
  size = 32,
  radius = 2,
  fontSize = 11,
  fallback,
  className,
  style,
}: AvatarProps) {
  const initial = name ? getInitial(name) : undefined;
  const resolvedColor = resolveColor(color);

  const nameFallback = initial ? (
    <div
      className='text-white-clear-100-v2 leading-[14px] text-center'
      style={{ fontFamily: '"JetBrains Mono"', fontWeight: 700, fontSize }}
    >
      {initial}
    </div>
  ) : null;

  return (
    <HeroAvatar
      src={src}
      showFallback={!src}
      fallback={fallback ?? nameFallback}
      classNames={{
        base: className,
      }}
      style={{
        width: size,
        height: size,
        minWidth: size,
        minHeight: size,
        borderRadius: radius,
        backgroundColor: resolvedColor,
        ...style,
      }}
    />
  );
}

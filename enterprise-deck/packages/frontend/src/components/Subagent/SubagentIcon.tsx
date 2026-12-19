import { SubagentColor } from '@verdent/main/types';
import clsx from 'clsx';

interface SubagentIconProps {
  name: string;
  color: SubagentColor;
  size?: number;
  className?: string;
}

const getAvatarColor = (color: SubagentColor) => {
  const map = {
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
  return map[color] || map['dark-green'];
};

const getFontSize = (size: number) => {
  return Math.max(10, Math.round(size * 0.33));
};

export const SubagentIcon = ({ name, color, size = 40, className }: SubagentIconProps) => {
  const fontSize = getFontSize(size);

  return (
    <div
      className={clsx(
        'flex-none rounded-full flex items-center justify-center text-white-clear-100-v2 font-[600]',
        className,
      )}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        fontSize: `${fontSize}px`,
        backgroundColor: getAvatarColor(color),
      }}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
};

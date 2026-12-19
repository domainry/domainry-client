import React from 'react';

const SIZE_MAP = { s: 10, m: 12, l: 20 } as const;
const DEFAULT_COLOR = '#11B87B';

export type TagsIconSize = keyof typeof SIZE_MAP | number;

export interface TagsIconProps extends Omit<React.SVGProps<SVGSVGElement>, 'color'> {
  size?: TagsIconSize;
  color?: string;
  colors?: string[];
  className?: string;
}

const tagPaths = (
  <>
    <path d='M19.479 6.751a2.23 2.23 0 0 0-2.23-2.23H12.63a2.23 2.23 0 0 0-1.577.654l-5.879 5.878a2.23 2.23 0 0 0 0 3.153l4.62 4.62c.87.87 2.282.87 3.153 0l5.878-5.879a2.23 2.23 0 0 0 .654-1.576zm1.622 4.62c0 1.021-.406 2-1.128 2.723l-5.879 5.878a3.85 3.85 0 0 1-5.447 0l-4.62-4.618a3.85 3.85 0 0 1 0-5.447l5.88-5.879A3.85 3.85 0 0 1 12.63 2.9h4.619A3.85 3.85 0 0 1 21.1 6.751z' />
    <path d='M17.046 8.474a1.52 1.52 0 1 1-3.04 0 1.52 1.52 0 0 1 3.04 0' />
  </>
);

export const TagsIcon: React.FC<TagsIconProps> = ({
  size = 'm',
  color = DEFAULT_COLOR,
  colors,
  className = '',
  ...props
}) => {
  const baseSize = typeof size === 'number' ? size : SIZE_MAP[size];
  const tagColors = colors?.length ? colors.slice(0, 3) : [color];
  const offset = 12;
  const viewBoxWidth = 24 + offset * (tagColors.length - 1);
  const width = baseSize * (1 + 0.5 * (tagColors.length - 1));

  return (
    <svg
      className={className}
      width={width}
      height={baseSize}
      xmlns='http://www.w3.org/2000/svg'
      fill='none'
      viewBox={`0 0 ${viewBoxWidth} 24`}
      {...props}
    >
      {[...tagColors].reverse().map((tagColor, index) => (
        <g
          key={`${tagColor}-${index}`}
          fill={tagColor}

          opacity={index === tagColors.length - 1 ? undefined : 0.75}
          transform={`translate(${index * offset} 0)`}
        >
          {tagPaths}
        </g>
      ))}
    </svg>
  );
};

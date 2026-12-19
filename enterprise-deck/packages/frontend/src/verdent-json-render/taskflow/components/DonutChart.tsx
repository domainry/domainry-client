import type { ComponentRenderProps } from '../../react';
import React, { useRef, useState } from 'react';

import type { DonutChartProps } from '../catalog';

import {
  type ChartHover,
  ChartTooltipPortal,
  chartTooltipStyle,
  mouseScreen,
  resolveChartColor,
  useFontColorStyle,
} from './shared';

const DONUT_COLORS: Record<string, string> = {
  info: 'var(--color-status-info-info-v2)',
  success: 'var(--color-status-success-success-v2)',
  warning: 'var(--color-status-warning-warning-v2)',
  error: 'var(--color-status-error-error-v2)',
  neutral: 'var(--color-black-clear-25-v2)',
};

const DONUT_FALLBACK_COLORS = ['info', 'success', 'warning', 'error', 'neutral'] as const;

const LEGEND_DOT_COLORS: Record<string, string> = {
  info: 'bg-status-info-info-v2',
  success: 'bg-status-success-success-v2',
  warning: 'bg-status-warning-warning-v2',
  error: 'bg-status-error-error-v2',
  neutral: 'bg-black-clear-25-v2',
};

export function DonutChart({ element }: ComponentRenderProps<DonutChartProps>) {
  const {
    segments = [],
    title,
    size = 96,
    strokeWidth = 10,
    showLegend = true,
    style: customStyle,
    className: customClassName,
  } = element.props ?? { segments: [] };
  const containerRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<ChartHover | null>(null);
  const fontColorStyle = useFontColorStyle();

  if (segments.length === 0) return null;

  const total = segments.reduce((sum, s) => sum + s.value, 0);
  if (total === 0) return null;

  const r = (size - strokeWidth - 2) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;

  let offset = 0;
  const arcs = segments.map((seg, i) => {
    const color = seg.color ?? DONUT_FALLBACK_COLORS[i % DONUT_FALLBACK_COLORS.length];
    const pct = seg.value / total;
    const dashLength = pct * circumference;
    const dashGap = circumference - dashLength;
    const currentOffset = offset;
    offset += dashLength;
    return { ...seg, color, dashLength, dashGap, currentOffset };
  });

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col gap-2 ${customClassName ?? ''}`}
      style={{ ...fontColorStyle, ...(customStyle as React.CSSProperties | undefined) }}
    >
      {title && (
        <span className='text-[12px] font-medium leading-4 text-black-clear-55-v2'>{title}</span>
      )}
      <div className='flex items-center gap-4'>
        <div className='shrink-0'>
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            style={{ transform: 'rotate(-90deg)' }}
          >
            <circle
              cx={cx}
              cy={cy}
              r={r}
              fill='none'
              stroke='var(--color-black-clear-6-v2)'
              strokeWidth={strokeWidth}
            />
            {arcs.map((arc, i) => {
              const isActive = hover?.index === i;
              const stroke = resolveChartColor(arc.color, DONUT_COLORS, 'info');
              return (
                <circle
                  key={i}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill='none'
                  stroke={stroke}
                  strokeWidth={isActive ? strokeWidth + 2 : strokeWidth}
                  strokeDasharray={`${arc.dashLength} ${arc.dashGap}`}
                  strokeDashoffset={-arc.currentOffset}
                  strokeLinecap='butt'
                  style={{
                    transition: 'stroke-width 150ms ease-out',
                    opacity: hover !== null && !isActive ? 0.4 : 1,
                    cursor: 'default',
                  }}
                  onMouseMove={e => setHover({ index: i, ...mouseScreen(e) })}
                  onMouseLeave={() => setHover(null)}
                />
              );
            })}
            <text
              x={cx}
              y={cy}
              textAnchor='middle'
              dominantBaseline='central'
              transform={`rotate(90 ${cx} ${cy})`}
              style={{ fontSize: 24, fontWeight: 700, fill: 'var(--color-black-clear-85-v2)' }}
            >
              {total}
            </text>
          </svg>
        </div>
        {showLegend && (
          <div className='flex flex-col gap-1.5 min-w-0'>
            {arcs.map((arc, i) => {
              const pct = Math.round((arc.value / total) * 100);
              const isActive = hover?.index === i;
              const dotColor = arc.color.startsWith('#') ? arc.color : undefined;
              const dotClass = dotColor
                ? ''
                : (LEGEND_DOT_COLORS[arc.color] ?? LEGEND_DOT_COLORS.neutral);
              return (
                <div
                  key={i}
                  className={`flex items-center gap-2 rounded-[2px] px-0.5 -mx-0.5 transition-colors duration-150 cursor-default ${isActive ? 'bg-black-clear-4-v2' : ''}`}
                  onMouseMove={e => setHover({ index: i, ...mouseScreen(e) })}
                  onMouseLeave={() => setHover(null)}
                >
                  <span
                    className={`shrink-0 w-[8px] h-[8px] rounded-full ${dotClass}`}
                    style={dotColor ? { backgroundColor: dotColor } : undefined}
                  />
                  <span
                    className={`text-[11px] leading-[14px] truncate transition-colors duration-150 ${isActive ? 'text-black-clear-85-v2 font-medium' : 'text-black-clear-55-v2'}`}
                  >
                    {arc.label}
                  </span>
                  <span className='shrink-0 text-[11px] leading-[14px] text-black-clear-45-v2 tabular-nums'>
                    {pct}%
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {hover !== null && (
        <ChartTooltipPortal>
          <div style={chartTooltipStyle(hover.x, hover.y)}>
            {arcs[hover.index].label}: {arcs[hover.index].value} (
            {Math.round((arcs[hover.index].value / total) * 100)}%)
          </div>
        </ChartTooltipPortal>
      )}
    </div>
  );
}

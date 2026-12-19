import type { ComponentRenderProps } from '../../react';
import React, { useRef, useState } from 'react';

import type { BarChartProps } from '../catalog';

import {
  type ChartHover,
  ChartTooltipPortal,
  chartTooltipStyle,
  mouseScreen,
  resolveChartColor,
  useFontColorStyle,
} from './shared';

const BAR_COLORS: Record<string, string> = {
  info: 'var(--color-status-info-info-v2)',
  success: 'var(--color-status-success-success-v2)',
  warning: 'var(--color-status-warning-warning-v2)',
  error: 'var(--color-status-error-error-v2)',
  neutral: 'var(--color-black-clear-25-v2)',
};

export function BarChart({ element }: ComponentRenderProps<BarChartProps>) {
  const {
    items = [],
    title,
    maxValue,
    showValues = true,
    style: customStyle,
    className: customClassName,
  } = element.props ?? { items: [] };
  const containerRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<ChartHover | null>(null);
  const fontColorStyle = useFontColorStyle();

  if (items.length === 0) return null;

  const max = maxValue ?? Math.max(...items.map(d => d.value), 1);
  const total = items.reduce((s, d) => s + d.value, 0);

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col gap-2 ${customClassName ?? ''}`}
      style={{ ...fontColorStyle, ...(customStyle as React.CSSProperties | undefined) }}
    >
      {title && (
        <span className='text-[12px] font-medium leading-4 text-black-clear-55-v2'>{title}</span>
      )}
      <div className='flex flex-col gap-1'>
        {items.map((item, i) => {
          const pct = Math.min((item.value / max) * 100, 100);
          const fill = resolveChartColor(item.color ?? 'info', BAR_COLORS, 'info');
          const isHovered = hover?.index === i;
          return (
            <div
              key={i}
              className={`flex items-center gap-2 rounded-[2px] px-1 py-0.5 transition-colors duration-150 ${isHovered ? 'bg-black-clear-4-v2' : ''}`}
              onMouseMove={e => setHover({ index: i, ...mouseScreen(e) })}
              onMouseLeave={() => setHover(null)}
            >
              <span className='shrink-0 w-[72px] text-[11px] leading-[14px] text-black-clear-55-v2 truncate text-right'>
                {item.label}
              </span>
              <div className='flex-1 h-[16px] rounded-[2px] bg-black-clear-4-v2 overflow-hidden'>
                <div
                  className='h-full rounded-[2px]'
                  style={{
                    width: `${pct}%`,
                    backgroundColor: fill,
                    opacity: hover !== null && !isHovered ? 0.5 : 1,
                    transition: 'opacity 150ms',
                    animation: 'tf-bar-grow 0.5s ease-out both',
                    animationDelay: `${i * 60}ms`,
                  }}
                />
              </div>
              {showValues && (
                <span className='shrink-0 w-[36px] text-[11px] leading-[14px] text-black-clear-45-v2 tabular-nums'>
                  {item.value}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {hover !== null && (
        <ChartTooltipPortal>
          <div style={chartTooltipStyle(hover.x, hover.y)}>
            {items[hover.index].label}: {items[hover.index].value} (
            {total > 0 ? Math.round((items[hover.index].value / total) * 100) : 0}%)
          </div>
        </ChartTooltipPortal>
      )}
    </div>
  );
}

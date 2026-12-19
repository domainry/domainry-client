import type { ComponentRenderProps } from '../../react';
import React, { useRef, useState } from 'react';

import type { StackedBarProps } from '../catalog';

import {
  type ChartHover,
  ChartTooltipPortal,
  chartTooltipStyle,
  mouseScreen,
  resolveChartColor,
} from './shared';

const STACKED_COLORS: Record<string, string> = {
  info: 'var(--color-status-info-info-v2)',
  success: 'var(--color-status-success-success-v2)',
  warning: 'var(--color-status-warning-warning-v2)',
  error: 'var(--color-status-error-error-v2)',
  neutral: 'var(--color-black-clear-25-v2)',
};

const STACKED_FALLBACK_COLORS = ['info', 'success', 'warning', 'error', 'neutral'] as const;

export function StackedBar({ element }: ComponentRenderProps<StackedBarProps>) {
  const {
    categories = [],
    series = [],
    title,
    showValues = true,
    showLegend = true,
    style: customStyle,
    className: customClassName,
  } = element.props ?? { categories: [], series: [] };
  const containerRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<ChartHover | null>(null);

  if (categories.length === 0 || series.length === 0) return null;

  const rowTotals = categories.map((_, ci) =>
    series.reduce((sum, s) => sum + (s.values[ci] ?? 0), 0),
  );
  const maxTotal = Math.max(...rowTotals, 1);

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col gap-2 ${customClassName ?? ''}`}
      style={customStyle as React.CSSProperties | undefined}
    >
      {title && (
        <span className='text-[12px] font-medium leading-4 text-black-clear-55-v2'>{title}</span>
      )}
      <div className='flex flex-col gap-1'>
        {categories.map((cat, ci) => {
          const isHov = hover?.index === ci;
          const total = rowTotals[ci];
          const barWidth = (total / maxTotal) * 100;
          return (
            <div
              key={ci}
              className={`flex items-center gap-2 rounded-[2px] px-1 py-0.5 transition-colors duration-150 ${isHov ? 'bg-black-clear-4-v2' : ''}`}
              onMouseMove={e => setHover({ index: ci, ...mouseScreen(e) })}
              onMouseLeave={() => setHover(null)}
            >
              <span className='shrink-0 w-[72px] text-[11px] leading-[14px] text-black-clear-55-v2 truncate text-right'>
                {cat}
              </span>
              <div className='flex-1 h-[16px] rounded-[2px] bg-black-clear-4-v2 overflow-hidden'>
                <div className='flex h-full' style={{ width: `${barWidth}%` }}>
                  {series.map((s, si) => {
                    const v = s.values[ci] ?? 0;
                    if (v === 0) return null;
                    const segPct = (v / total) * 100;
                    const color = resolveChartColor(
                      s.color ?? STACKED_FALLBACK_COLORS[si % STACKED_FALLBACK_COLORS.length],
                      STACKED_COLORS,
                      'info',
                    );
                    return (
                      <div
                        key={si}
                        className='h-full'
                        style={{
                          width: `${segPct}%`,
                          backgroundColor: color,
                          opacity: hover !== null && !isHov ? 0.5 : 1,
                          transition: 'opacity 150ms',
                        }}
                      />
                    );
                  })}
                </div>
              </div>
              {showValues && (
                <span className='shrink-0 w-[36px] text-[11px] leading-[14px] text-black-clear-45-v2 tabular-nums'>
                  {total}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {showLegend && (
        <div className='flex flex-wrap gap-x-3 gap-y-0.5 px-1'>
          {series.map((s, si) => {
            const color = resolveChartColor(
              s.color ?? STACKED_FALLBACK_COLORS[si % STACKED_FALLBACK_COLORS.length],
              STACKED_COLORS,
              'info',
            );
            return (
              <div key={si} className='flex items-center gap-1'>
                <span
                  className='w-[8px] h-[8px] rounded-[2px]'
                  style={{ backgroundColor: color }}
                />
                <span className='text-[11px] leading-[14px] text-black-clear-55-v2'>{s.label}</span>
              </div>
            );
          })}
        </div>
      )}
      {hover !== null && (
        <ChartTooltipPortal>
          <div style={chartTooltipStyle(hover.x, hover.y)}>
            {categories[hover.index]}: {rowTotals[hover.index]} —{' '}
            {series.map(s => `${s.label}: ${s.values[hover.index] ?? 0}`).join(', ')}
          </div>
        </ChartTooltipPortal>
      )}
    </div>
  );
}

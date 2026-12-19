import type { ComponentRenderProps } from '../../react';
import React, { useRef, useState } from 'react';

import type { ProgressBarProps } from '../catalog';

import { ChartTooltipPortal, chartTooltipStyle, mouseScreen } from './shared';

const PROGRESS_COLORS: Record<string, string> = {
  info: 'var(--color-status-info-info-v2)',
  success: 'var(--color-status-success-success-v2)',
  warning: 'var(--color-status-warning-warning-v2)',
  error: 'var(--color-status-error-error-v2)',
};

export function ProgressBar({ element }: ComponentRenderProps<ProgressBarProps>) {
  const {
    value = 0,
    max = 100,
    label,
    color = 'info',
    showValue = true,
    style: customStyle,
    className: customClassName,
  } = element.props ?? { value: 0 };
  const containerRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);

  const pct = Math.min(Math.max((value / max) * 100, 0), 100);
  const fill = PROGRESS_COLORS[color] ?? PROGRESS_COLORS.info;
  const labelPrefix = label ? `${label}: ` : '';

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col gap-1.5 ${customClassName ?? ''}`}
      style={customStyle as React.CSSProperties | undefined}
      onMouseMove={e => setHover(mouseScreen(e))}
      onMouseLeave={() => setHover(null)}
    >
      {(label || showValue) && (
        <div className='flex items-center justify-between'>
          {label && (
            <span className='text-[12px] font-medium leading-4 text-black-clear-55-v2'>
              {label}
            </span>
          )}
          {showValue && (
            <span className='text-[11px] leading-[14px] text-black-clear-45-v2 tabular-nums'>
              {Math.round(pct)}%
            </span>
          )}
        </div>
      )}
      <div className='h-[6px] rounded-full bg-black-clear-4-v2 overflow-hidden'>
        <div
          className='h-full rounded-full'
          style={{
            width: `${pct}%`,
            backgroundColor: fill,
            transition: 'width 0.5s ease-out',
          }}
        />
      </div>
      {hover !== null && (
        <ChartTooltipPortal>
          <div style={chartTooltipStyle(hover.x, hover.y)}>
            {labelPrefix}
            {value}/{max} ({Math.round(pct)}%)
          </div>
        </ChartTooltipPortal>
      )}
    </div>
  );
}

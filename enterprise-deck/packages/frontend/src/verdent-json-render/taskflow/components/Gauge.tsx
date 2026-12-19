import type { ComponentRenderProps } from '../../react';
import React, { useRef, useState } from 'react';

import type { GaugeProps } from '../catalog';

import { ChartTooltipPortal, chartTooltipStyle, mouseScreen } from './shared';

const GAUGE_COLORS: Record<string, string> = {
  info: 'var(--color-status-info-info-v2)',
  success: 'var(--color-status-success-success-v2)',
  warning: 'var(--color-status-warning-warning-v2)',
  error: 'var(--color-status-error-error-v2)',
};

export function Gauge({ element }: ComponentRenderProps<GaugeProps>) {
  const {
    value = 0,
    max = 100,
    target,
    label,
    color = 'info',
    size = 80,
    style: customStyle,
    className: customClassName,
  } = element.props ?? { value: 0 };
  const containerRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);

  const pct = Math.min(Math.max(value / max, 0), 1);
  const fill = GAUGE_COLORS[color] ?? GAUGE_COLORS.info;

  const strokeW = 6;
  const pad = strokeW / 2 + 1;
  const r = (size - pad * 2) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const svgH = cy + r + pad;
  const halfCircumference = Math.PI * r;
  const dashLength = pct * halfCircumference;
  const dashGap = halfCircumference - dashLength;

  const targetAngle =
    target !== undefined ? Math.min(Math.max(target / max, 0), 1) * Math.PI : null;

  const labelPrefix = label ? `${label}: ` : '';

  return (
    <div
      ref={containerRef}
      className={`flex flex-col items-center gap-1 relative ${customClassName ?? ''}`}
      style={customStyle as React.CSSProperties | undefined}
      onMouseMove={e => setHover(mouseScreen(e))}
      onMouseLeave={() => setHover(null)}
    >
      <svg width={size} height={svgH} viewBox={`0 0 ${size} ${svgH}`}>
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill='none'
          stroke='var(--color-black-clear-6-v2)'
          strokeWidth={strokeW}
          strokeLinecap='round'
        />
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill='none'
          stroke={fill}
          strokeWidth={strokeW}
          strokeLinecap='round'
          strokeDasharray={`${dashLength} ${dashGap}`}
        />
        {targetAngle !== null && (
          <line
            x1={cx - r * Math.cos(targetAngle)}
            y1={cy - r * Math.sin(targetAngle)}
            x2={cx - (r + 6) * Math.cos(targetAngle)}
            y2={cy - (r + 6) * Math.sin(targetAngle)}
            stroke='var(--color-black-clear-45-v2)'
            strokeWidth={2}
            strokeLinecap='round'
          />
        )}
        <text
          x={cx}
          y={cy - 4}
          textAnchor='middle'
          dominantBaseline='central'
          style={{ fontSize: 16, fontWeight: 700, fill: 'var(--color-black-clear-85-v2)' }}
        >
          {value}
        </text>
      </svg>
      {label && (
        <span className='text-[11px] font-medium leading-4 text-black-clear-45-v2 truncate'>
          {label}
        </span>
      )}
      {hover !== null && (
        <ChartTooltipPortal>
          <div style={chartTooltipStyle(hover.x, hover.y)}>
            {labelPrefix}
            {value}/{max} ({Math.round(pct * 100)}%)
            {target !== undefined ? ` · target: ${target}` : ''}
          </div>
        </ChartTooltipPortal>
      )}
    </div>
  );
}

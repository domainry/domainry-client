import type { ComponentRenderProps } from '../../react';
import React, { useState, useRef, useEffect } from 'react';

import type { LineChartProps } from '../catalog';

import { resolveChartColor, SvgChartTooltip } from './shared';

const LINE_COLORS: Record<string, string> = {
  info: 'var(--color-status-info-info-v2)',
  success: 'var(--color-status-success-success-v2)',
  warning: 'var(--color-status-warning-warning-v2)',
  error: 'var(--color-status-error-error-v2)',
  neutral: 'var(--color-black-clear-25-v2)',
};

const LINE_FALLBACK_COLORS = ['info', 'success', 'warning', 'error', 'neutral'] as const;

export function LineChart({ element }: ComponentRenderProps<LineChartProps>) {
  const {
    series = [],
    labels = [],
    title,
    showDots = true,
    height = 120,
    style: customStyle,
    className: customClassName,
  } = element.props ?? { series: [], labels: [] };
  const [hovered, setHovered] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    observer.observe(containerRef.current);
    setContainerWidth(containerRef.current.clientWidth);
    return () => observer.disconnect();
  }, []);

  if (series.length === 0 || labels.length === 0) return null;

  const allValues = series.flatMap(s => s.data);
  const minVal = Math.min(...allValues, 0);
  const maxVal = Math.max(...allValues, 1);
  const range = maxVal - minVal || 1;

  const chartW = containerWidth || 280;
  const chartH = height;
  const padX = 40;
  const padY = 20;
  const plotW = chartW - padX;
  const plotH = chartH - padY * 2;

  const toX = (i: number) => padX + (i / Math.max(labels.length - 1, 1)) * plotW;
  const toY = (v: number) => padY + plotH - ((v - minVal) / range) * plotH;

  return (
    <div
      ref={containerRef}
      className={`flex flex-col gap-2 w-full ${customClassName ?? ''}`}
      style={customStyle as React.CSSProperties | undefined}
    >
      {title && (
        <span className='text-[12px] font-medium leading-4 text-black-clear-55-v2'>{title}</span>
      )}
      <svg
        width='100%'
        height={chartH}
        viewBox={`0 0 ${chartW} ${chartH}`}
        className='overflow-visible'
        onMouseLeave={() => setHovered(null)}
      >
        <text
          x={padX - 4}
          y={padY}
          textAnchor='end'
          dominantBaseline='central'
          style={{ fontSize: 9, fill: 'var(--color-black-clear-35-v2)' }}
        >
          {maxVal}
        </text>
        <text
          x={padX - 4}
          y={padY + plotH}
          textAnchor='end'
          dominantBaseline='central'
          style={{ fontSize: 9, fill: 'var(--color-black-clear-35-v2)' }}
        >
          {minVal}
        </text>
        <line
          x1={padX}
          y1={padY}
          x2={padX + plotW}
          y2={padY}
          stroke='var(--color-black-clear-6-v2)'
          strokeWidth={0.5}
        />
        <line
          x1={padX}
          y1={padY + plotH}
          x2={padX + plotW}
          y2={padY + plotH}
          stroke='var(--color-black-clear-6-v2)'
          strokeWidth={0.5}
        />
        {labels.map((lbl, i) => (
          <text
            key={i}
            x={toX(i)}
            y={chartH - 2}
            textAnchor='middle'
            style={{ fontSize: 9, fill: 'var(--color-black-clear-35-v2)' }}
          >
            {lbl}
          </text>
        ))}
        {series.map((s, si) => {
          const color = resolveChartColor(
            s.color ?? LINE_FALLBACK_COLORS[si % LINE_FALLBACK_COLORS.length],
            LINE_COLORS,
            'info',
          );
          const points = s.data.map((v, i) => `${toX(i)},${toY(v)}`).join(' ');
          return (
            <g key={si}>
              <polyline
                fill='none'
                stroke={color}
                strokeWidth={2}
                strokeLinejoin='round'
                strokeLinecap='round'
                points={points}
              />
              {showDots &&
                s.data.map((v, i) => (
                  <circle
                    key={i}
                    cx={toX(i)}
                    cy={toY(v)}
                    r={hovered === i ? 4 : 2.5}
                    fill={color}
                    style={{ transition: 'r 150ms ease-out' }}
                  />
                ))}
            </g>
          );
        })}
        {hovered !== null && (
          <line
            x1={toX(hovered)}
            y1={padY}
            x2={toX(hovered)}
            y2={padY + plotH}
            stroke='var(--color-black-clear-15-v2)'
            strokeWidth={1}
            strokeDasharray='3 2'
          />
        )}
        {hovered !== null &&
          (() => {
            const topY = Math.min(...series.map(s => toY(s.data[hovered] ?? 0)));
            const tooltipLines = [
              labels[hovered],
              ...series.map(s => {
                const lbl = s.label;
                const v = s.data[hovered] ?? '-';
                return `${lbl}: ${v}`;
              }),
            ];
            return <SvgChartTooltip x={toX(hovered)} y={topY} lines={tooltipLines} />;
          })()}
        {labels.map((_, i) => {
          const w = plotW / labels.length;
          return (
            <rect
              key={i}
              x={toX(i) - w / 2}
              y={padY}
              width={w}
              height={plotH}
              fill='transparent'
              onMouseEnter={() => setHovered(i)}
            />
          );
        })}
      </svg>
      {series.length > 1 && (
        <div className='flex flex-wrap gap-x-3 gap-y-0.5 px-1'>
          {series.map((s, si) => {
            const color = resolveChartColor(
              s.color ?? LINE_FALLBACK_COLORS[si % LINE_FALLBACK_COLORS.length],
              LINE_COLORS,
              'info',
            );
            return (
              <div key={si} className='flex items-center gap-1'>
                <span className='w-[8px] h-[2px] rounded-full' style={{ backgroundColor: color }} />
                <span className='text-[11px] leading-[14px] text-black-clear-55-v2'>{s.label}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

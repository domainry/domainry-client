import { Tooltip } from '@verdent/design/v2';
import React, { type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { LoadingLottie } from '@verdent/design/v2';
import { TerminalCompleteIcon, TodoNsIcon } from '@verdent/design/icons';

export function safeChildren(children: unknown): ReactNode {
  return children as ReactNode;
}

export function TruncateWithTooltip({
  children,
  className,
}: {
  children?: ReactNode;
  className?: string;
}) {
  if (children == null) return null;

  return (
    <Tooltip content={children}>
      <span className={`block truncate ${className ?? ''}`}>{children}</span>
    </Tooltip>
  );
}

export const CanvasFontColorContext = React.createContext<string | undefined>(undefined);

export function useFontColorStyle(): React.CSSProperties | undefined {
  const fontColor = React.useContext(CanvasFontColorContext);
  return fontColor ? { color: fontColor } : undefined;
}

export interface ChartHover {
  index: number;
  x: number;
  y: number;
}

const CHART_TOOLTIP_BASE: React.CSSProperties = {
  position: 'absolute',
  left: 0,
  top: 0,
  padding: '4px 10px',
  borderRadius: 6,
  backgroundColor: '#1c1c1e',
  boxShadow: '0 2px 8px rgba(0,0,0,0.16)',
  fontSize: 11,
  lineHeight: '14px',
  color: '#fff',
  whiteSpace: 'nowrap',
  pointerEvents: 'none',
  zIndex: 50,
  willChange: 'transform',
};

export function chartTooltipStyle(x: number, y: number): React.CSSProperties {
  return {
    ...CHART_TOOLTIP_BASE,
    transform: `translate(calc(${x}px - 50%), calc(${y}px - 100% - 10px))`,
  };
}

export function mouseScreen(e: React.MouseEvent): { x: number; y: number } {
  return { x: e.clientX, y: e.clientY };
}

export function ChartTooltipPortal({ children }: { children: ReactNode }) {
  return createPortal(children, document.body);
}

export function mouseRelative(
  e: React.MouseEvent,
  ref: React.RefObject<HTMLElement | null>,
): { x: number; y: number } {
  const rect = ref.current?.getBoundingClientRect();
  if (!rect) return { x: 0, y: 0 };
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

export function resolveChartColor(
  color: string,
  colorMap: Record<string, string>,
  fallbackKey: string,
): string {
  if (color.startsWith('#')) return color;
  return colorMap[color] ?? colorMap[fallbackKey];
}

export function SvgChartTooltip({
  x,
  y,
  lines,
  align = 'center',
}: {
  x: number;
  y: number;
  lines: string[];
  align?: 'center' | 'left';
}) {
  if (lines.length === 0) return null;
  const charWidth = 6.2;
  const lineHeight = 14;
  const px = 8;
  const py = 5;
  const maxLen = Math.max(...lines.map(l => l.length));
  const w = maxLen * charWidth + px * 2;
  const h = lines.length * lineHeight + py * 2;
  const left = align === 'center' ? x - w / 2 : x;
  const top = y - h - 8;
  const arrowX = align === 'center' ? x : x + 12;

  return (
    <g style={{ pointerEvents: 'none' }}>
      <rect x={left} y={top} width={w} height={h} rx={4} fill='#1c1c1e' />
      <polygon
        points={`${arrowX - 4},${top + h} ${arrowX + 4},${top + h} ${arrowX},${top + h + 5}`}
        fill='#1c1c1e'
      />
      {lines.map((line, i) => (
        <text
          key={i}
          x={left + px}
          y={top + py + (i + 1) * lineHeight - 3}
          style={{ fontSize: 11, fill: '#fff', fontFamily: 'inherit' }}
        >
          {line}
        </text>
      ))}
    </g>
  );
}

export function StatusDot({ status, size = 14 }: { status: string; size?: number }): ReactNode {
  if (status === 'in_progress') {
    return (
      <LoadingLottie
        className={`w-[${size}px] h-[${size}px]`}
        style={{ width: size, height: size }}
      />
    );
  }

  if (status === 'done') {
    return (
      <TerminalCompleteIcon size={size} className='text-[var(--color-status-success-success-v2)]' />
    );
  }

  return <TodoNsIcon size={size} className='text-[var(--color-black-clear-25-v2)]' />;
}

export function EmptyIcon() {
  return (
    <svg width={36} height={36} viewBox='0 0 32 32' fill='none'>
      <rect
        x='4'
        y='6'
        width='24'
        height='20'
        rx='4'
        stroke='var(--color-black-clear-25-v2)'
        strokeWidth='2'
      />
      <line
        x1='9'
        y1='13'
        x2='23'
        y2='13'
        stroke='var(--color-black-clear-15-v2)'
        strokeWidth='2'
        strokeLinecap='round'
      />
      <line
        x1='9'
        y1='18'
        x2='18'
        y2='18'
        stroke='var(--color-black-clear-15-v2)'
        strokeWidth='2'
        strokeLinecap='round'
      />
    </svg>
  );
}

export function SearchIcon() {
  return (
    <svg width={36} height={36} viewBox='0 0 32 32' fill='none'>
      <circle cx='14' cy='14' r='8' stroke='var(--color-black-clear-25-v2)' strokeWidth='2' />
      <line
        x1='20'
        y1='20'
        x2='27'
        y2='27'
        stroke='var(--color-black-clear-25-v2)'
        strokeWidth='2'
        strokeLinecap='round'
      />
    </svg>
  );
}

export function FilterIcon() {
  return (
    <svg width={36} height={36} viewBox='0 0 32 32' fill='none'>
      <path
        d='M5 8H27M9 16H23M13 24H19'
        stroke='var(--color-black-clear-25-v2)'
        strokeWidth='2'
        strokeLinecap='round'
      />
    </svg>
  );
}

const TASKFLOW_STYLES = `
@keyframes tf-fade-slide-in {
  from { opacity: 0; transform: translateY(8px); }
  to   { opacity: 1; transform: translateY(0); }
}
@keyframes tf-bar-grow {
  from { width: 0; }
}
.tf-stagger-enter > * {
  animation: tf-fade-slide-in 0.3s ease-out both;
}
.tf-stagger-enter > *:nth-child(1) { animation-delay: 0ms; }
.tf-stagger-enter > *:nth-child(2) { animation-delay: 60ms; }
.tf-stagger-enter > *:nth-child(3) { animation-delay: 120ms; }
.tf-stagger-enter > *:nth-child(4) { animation-delay: 180ms; }
.tf-stagger-enter > *:nth-child(5) { animation-delay: 240ms; }
.tf-stagger-enter > *:nth-child(n+6) { animation-delay: 300ms; }
@media (prefers-reduced-motion: reduce) {
  .tf-stagger-enter > * { animation: none; }
  @keyframes tf-bar-grow { from { width: unset; } }
}
`;

if (typeof document !== 'undefined') {
  const id = 'tf-stagger-styles';
  if (!document.getElementById(id)) {
    const style = document.createElement('style');
    style.id = id;
    style.textContent = TASKFLOW_STYLES;
    document.head.appendChild(style);
  }
}

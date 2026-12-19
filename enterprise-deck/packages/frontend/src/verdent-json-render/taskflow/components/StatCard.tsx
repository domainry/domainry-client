import React from 'react';
import type { ComponentRenderProps } from '../../react';

import type { StatCardProps } from '../catalog';

import { TruncateWithTooltip } from './shared';

const TREND_ICONS: Record<string, { symbol: string; cls: string }> = {
  up: { symbol: '\u2191', cls: 'text-status-success-success-v2' },
  down: { symbol: '\u2193', cls: 'text-status-error-error-v2' },
  flat: { symbol: '\u2192', cls: 'text-black-clear-45-v2' },
};

export function StatCard({ element }: ComponentRenderProps<StatCardProps>) {
  const {
    label,
    value,
    trend,
    trendLabel,
    icon,
    style: customStyle,
    className: customClassName,
  } = element.props ?? { label: '', value: '' };

  const trendInfo = trend ? (TREND_ICONS[trend] ?? TREND_ICONS.flat) : null;

  return (
    <div
      className={`flex flex-col rounded-[6px] pt-[12px] pb-[8px] px-[12px] border-[0.5px] border-border-clear-10-6-v2 bg-background-manger-modal-v2 ${customClassName ?? ''}`}
      style={customStyle as React.CSSProperties | undefined}
    >
      <div className='flex items-start gap-[6px] min-w-0'>
        {icon && <span className='text-[12px] leading-[18px]'>{icon}</span>}
        <span className='min-w-0 text-[12px] font-normal leading-[18px] text-black-clear-45-v2 whitespace-nowrap truncate'>
          <TruncateWithTooltip>{label}</TruncateWithTooltip>
        </span>
      </div>
      <div className='flex items-center min-w-0'>
        <span className='min-w-0 text-[24px] font-semibold leading-[36px] text-black-clear-85-v2 tabular-nums'>
          <TruncateWithTooltip>{value}</TruncateWithTooltip>
        </span>
        {trendInfo && trendLabel && (
          <span
            className={`shrink-0 ml-[8px] text-[12px] font-semibold leading-[18px] ${trendInfo.cls}`}
          >
            {trendInfo.symbol} {trendLabel}
          </span>
        )}
      </div>
    </div>
  );
}

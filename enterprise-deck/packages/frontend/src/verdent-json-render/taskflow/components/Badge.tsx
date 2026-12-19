import React from 'react';
import type { ComponentRenderProps } from '../../react';

import type { BadgeProps } from '../catalog';

import {
  HintiLineIcon,
  TerminalCompleteIcon,
  TerminalFailureIcon,
  WarnLineIcon,
} from '@verdent/design/icons';
import { TruncateWithTooltip } from './shared';

const BADGE_VARIANTS: Record<
  string,
  { icon: React.FC<{ size?: number | string; className?: string }>; iconColor: string }
> = {
  info: { icon: HintiLineIcon, iconColor: 'text-status-info-info-v2' },
  success: { icon: TerminalCompleteIcon, iconColor: 'text-status-success-success-v2' },
  warning: { icon: WarnLineIcon, iconColor: 'text-status-warning-warning-v2' },
  error: { icon: TerminalFailureIcon, iconColor: 'text-status-error-error-v2' },
};

export function Badge({ element }: ComponentRenderProps<BadgeProps>) {
  const {
    label,
    variant = 'neutral',
    style: customStyle,
    className: customClassName,
  } = element.props ?? {
    label: '',
    variant: 'neutral' as const,
  };

  const badgeVariant = BADGE_VARIANTS[variant];

  return (
    <span
      className={`inline-flex items-center rounded-[2px] px-[6px] gap-[4px] border border-[var(--color-black-clear-10-v2)] ${customClassName ?? ''}`}
      style={customStyle as React.CSSProperties | undefined}
    >
      {badgeVariant && (
        <badgeVariant.icon size={12} className={`shrink-0 ${badgeVariant.iconColor}`} />
      )}
      <span className='text-[12px] font-normal leading-[18px] whitespace-nowrap text-[var(--color-black-clear-65-v2)]'>
        <TruncateWithTooltip className='max-w-[120px]'>{label}</TruncateWithTooltip>
      </span>
    </span>
  );
}

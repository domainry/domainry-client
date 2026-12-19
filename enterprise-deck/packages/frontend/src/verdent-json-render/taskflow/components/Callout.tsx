import type { ComponentRenderProps } from '../../react';
import React from 'react';

import type { CalloutProps } from '../catalog';

const CALLOUT_STYLES: Record<string, { bg: string; border: string; icon: string; text: string }> = {
  info: {
    bg: 'bg-status-info-info-transparent-v2',
    border: 'border-status-info-info-transparent-v2',
    icon: '\u2139\uFE0F',
    text: 'text-status-info-info-v2',
  },
  warning: {
    bg: 'bg-status-warning-warning-transparent-v2',
    border: 'border-status-warning-warning-transparent-v2',
    icon: '\u26A0\uFE0F',
    text: 'text-status-warning-warning-v2',
  },
  error: {
    bg: 'bg-status-error-error-transparent-v2',
    border: 'border-status-error-error-transparent-v2',
    icon: '\u274C',
    text: 'text-status-error-error-v2',
  },
  success: {
    bg: 'bg-status-success-success-transparent-v2',
    border: 'border-status-success-success-transparent-v2',
    icon: '\u2705',
    text: 'text-status-success-success-v2',
  },
};

export function Callout({ element }: ComponentRenderProps<CalloutProps>) {
  const {
    content,
    variant = 'info',
    title,
    style: customStyle,
    className: customClassName,
  } = element.props ?? { content: '' };

  const calloutStyle = CALLOUT_STYLES[variant] ?? CALLOUT_STYLES.info;

  return (
    <div
      className={`flex gap-2.5 rounded-[8px] p-3 border-[0.5px] ${calloutStyle.bg} ${calloutStyle.border} ${customClassName ?? ''}`}
      style={customStyle as React.CSSProperties | undefined}
    >
      <span className='shrink-0 text-[14px] leading-5 mt-[1px]'>{calloutStyle.icon}</span>
      <div className='flex flex-col gap-0.5 min-w-0 break-words'>
        {title && (
          <span className={`text-[13px] font-semibold leading-[18px] ${calloutStyle.text}`}>
            {title}
          </span>
        )}
        <p className='text-[12px] leading-[18px] text-black-clear-65-v2'>{content}</p>
      </div>
    </div>
  );
}

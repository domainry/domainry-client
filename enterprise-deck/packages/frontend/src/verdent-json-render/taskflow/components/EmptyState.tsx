import type { ComponentRenderProps } from '../../react';
import React from 'react';

import type { EmptyStateProps } from '../catalog';

import { PulseIcon } from '@verdent/design/icons';
import { useFontColorStyle } from './shared';

export function EmptyState({ element }: ComponentRenderProps<EmptyStateProps>) {
  const {
    message = 'No activity yet',
    description,
    icon,
    style: customStyle,
    className: customClassName,
  } = element.props ?? {};
  const fontColorStyle = useFontColorStyle();

  return (
    <div
      className={`flex flex-col items-center justify-center gap-[4px] pb-[4px] ${customClassName ?? ''}`}
      style={{ ...fontColorStyle, ...(customStyle as React.CSSProperties | undefined) }}
    >
      <PulseIcon size={28} className='text-black-clear-25-v2' />
      <div className='flex flex-col items-center gap-[4px] text-center'>
        <span className='text-[12px] font-medium leading-[18px] text-black-clear-45-v2'>
          {message}
        </span>
        {description && (
          <span className='text-[11px] font-normal leading-[16px] text-black-clear-25-v2 max-w-[200px]'>
            {description}
          </span>
        )}
      </div>
    </div>
  );
}

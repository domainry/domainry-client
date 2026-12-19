import type { ComponentRenderProps } from '../../react';
import React from 'react';

import type { ColumnProps } from '../catalog';

import { safeChildren, useFontColorStyle } from './shared';

export function Column({ element, children }: ComponentRenderProps<ColumnProps>) {
  const { title, style: customStyle, className: customClassName } = element.props ?? {};
  const fontColorStyle = useFontColorStyle();

  return (
    <div
      className={`flex flex-col min-w-0 gap-3 break-inside-avoid ${customClassName ?? ''}`}
      style={{ ...fontColorStyle, ...(customStyle as React.CSSProperties | undefined) }}
    >
      {title ? (
        <div className='flex items-center min-w-0 gap-2 px-1 pb-2 border-b-[1px] border-black-clear-6-v2'>
          <span className='block min-w-0 truncate text-[12px] font-medium leading-[16px] text-black-clear-45-v2 uppercase tracking-[0.05em]'>
            {title}
          </span>
        </div>
      ) : null}
      <div className='flex flex-col gap-3'>{safeChildren(children)}</div>
    </div>
  );
}

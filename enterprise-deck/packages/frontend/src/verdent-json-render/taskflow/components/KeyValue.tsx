import type { ComponentRenderProps } from '../../react';
import React from 'react';

import type { KeyValueProps } from '../catalog';

export function KeyValue({ element }: ComponentRenderProps<KeyValueProps>) {
  const {
    items = [],
    layout = 'vertical',
    style: customStyle,
    className: customClassName,
  } = element.props ?? { items: [] };

  if (items.length === 0) return null;

  if (layout === 'inline') {
    return (
      <div
        className={`flex flex-wrap gap-x-4 gap-y-1 ${customClassName ?? ''}`}
        style={customStyle as React.CSSProperties | undefined}
      >
        {items.map((item, i) => (
          <div key={i} className='flex items-center gap-1.5'>
            <span className='text-[11px] leading-[14px] text-black-clear-35-v2'>{item.key}:</span>
            <span className='text-[12px] leading-[16px] text-black-clear-65-v2 font-medium'>
              {item.value}
            </span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col gap-0.5 ${customClassName ?? ''}`}
      style={customStyle as React.CSSProperties | undefined}
    >
      {items.map((item, i) => (
        <div
          key={i}
          className={`flex items-baseline gap-2 py-1.5 ${i < items.length - 1 ? 'border-b-[0.5px] border-dashed border-black-clear-6-v2' : ''}`}
        >
          <span className='shrink-0 min-w-[100px] max-w-[150px] text-[11px] leading-[14px] text-black-clear-35-v2 text-right truncate'>
            {item.key}
          </span>
          <span className='text-[12px] leading-[16px] text-black-clear-65-v2 font-medium min-w-0 break-words'>
            {item.value}
          </span>
        </div>
      ))}
    </div>
  );
}

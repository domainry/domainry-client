import type { ComponentRenderProps } from '../../react';
import React from 'react';

import type { ListProps } from '../catalog';

import { StatusDot, useFontColorStyle } from './shared';

export function List({ element }: ComponentRenderProps<ListProps>) {
  const { items = [], style: customStyle, className: customClassName } = element.props ?? {};
  const fontColorStyle = useFontColorStyle();

  if (items.length === 0) return null;

  return (
    <div
      className={`flex flex-col ${customClassName ?? ''}`}
      style={{ ...fontColorStyle, ...(customStyle as React.CSSProperties | undefined) }}
    >
      {items.map((item, index) => (
        <div
          key={`${item.label}-${index}`}
          className={`flex items-start gap-[6px] py-[6px] ${index < items.length - 1 ? 'border-b border-[var(--color-black-clear-4-v2)]' : ''}`}
        >
          {item.status ? (
            <div className='shrink-0 py-[4px]'>
              <StatusDot status={item.status} size={12} />
            </div>
          ) : (
            <div className='shrink-0 py-[4px] flex items-center'>
              <span className='w-[5px] h-[5px] rounded-full bg-black-clear-25-v2' />
            </div>
          )}
          <div className='flex flex-col min-w-0 break-words'>
            <span
              className={`text-[13px] leading-[20px] ${item.status === 'done' ? 'text-black-clear-45-v2 line-through' : 'text-black-clear-85-v2'}`}
            >
              {item.label}
            </span>
            {item.description && (
              <span className='text-[12px] leading-[18px] text-black-clear-45-v2'>
                {item.description}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

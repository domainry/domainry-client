import type { ComponentRenderProps } from '../../react';
import React, { useState } from 'react';

import type { AccordionProps } from '../catalog';

import { ArrowRightIcon } from '@verdent/design/icons';

export function Accordion({ element }: ComponentRenderProps<AccordionProps>) {
  const {
    items = [],
    defaultOpen = -1,
    style: customStyle,
    className: customClassName,
  } = element.props ?? { items: [] };
  const [openSet, setOpenSet] = useState<Set<number>>(() =>
    defaultOpen >= 0 ? new Set([defaultOpen]) : new Set(),
  );

  if (items.length === 0) return null;

  const toggle = (idx: number) => {
    setOpenSet(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  return (
    <div
      className={`flex flex-col rounded-[6px] border-[0.5px] border-border-clear-10-6-v2 bg-background-manger-modal-v2 overflow-hidden ${customClassName ?? ''}`}
      style={customStyle as React.CSSProperties | undefined}
    >
      {items.map((item, i) => {
        const isOpen = openSet.has(i);
        return (
          <div
            key={i}
            className={
              i < items.length - 1
                ? 'border-b-[0.5px] border-[var(--color-border-clear-10-6-v2)]'
                : ''
            }
          >
            <button
              type='button'
              onClick={() => toggle(i)}
              className='flex items-start gap-[6px] w-full px-[12px] py-[8px] text-left cursor-pointer'
            >
              <div className='shrink-0 pt-[3px]'>
                <ArrowRightIcon
                  size={16}
                  className={`text-black-clear-45-v2 transition-transform duration-150 ${isOpen ? 'rotate-90' : ''}`}
                />
              </div>
              <div className='flex-1 min-w-0 flex flex-col gap-[4px]'>
                <span className='block truncate text-[13px] font-medium leading-[20px] text-black-clear-85-v2'>
                  {item.title}
                </span>
                {isOpen && (
                  <p className='text-[12px] font-normal leading-[18px] text-black-clear-45-v2'>
                    {item.content}
                  </p>
                )}
              </div>
            </button>
          </div>
        );
      })}
    </div>
  );
}

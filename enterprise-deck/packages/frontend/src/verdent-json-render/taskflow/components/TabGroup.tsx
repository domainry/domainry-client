import React, { useState } from 'react';
import type { ComponentRenderProps } from '../../react';

import type { TabGroupProps } from '../catalog';

import { useFontColorStyle } from './shared';

export function TabGroup({ element, spec, children }: ComponentRenderProps<TabGroupProps>) {
  const { defaultIndex = 0, style: customStyle, className: customClassName } = element.props ?? {};
  const [activeIndex, setActiveIndex] = useState(defaultIndex);
  const fontColorStyle = useFontColorStyle();

  const childIds = element.children ?? [];

  const tabs = childIds.map((id, i) => {
    const child = spec.elements[id];
    const label = (child?.props as Record<string, unknown> | undefined)?.label;
    return { id, label: typeof label === 'string' ? label : `Tab ${i + 1}` };
  });

  const childArray = React.Children.toArray(children);

  return (
    <div
      className={`flex flex-col ${customClassName ?? ''}`}
      style={{ ...fontColorStyle, ...(customStyle as React.CSSProperties | undefined) }}
    >
      <div className='flex items-center gap-[8px] h-[32px] border-b border-[var(--color-black-clear-4-v2)]'>
        {tabs.map((tab, i) => (
          <button
            key={tab.id}
            type='button'
            onClick={() => setActiveIndex(i)}
            className={`relative px-[10px] py-[6px] text-[13px] font-medium leading-[20px] whitespace-nowrap transition-colors duration-150 cursor-pointer ${
              i === activeIndex
                ? 'text-black-clear-85-v2 border-b border-[var(--color-black-clear-85-v2)]'
                : 'text-black-clear-45-v2 hover:text-black-clear-65-v2'
            }`}
          >
            <span className='block max-w-[120px] truncate'>{tab.label}</span>
          </button>
        ))}
      </div>
      <div className='px-[10px] py-[12px]'>{childArray[activeIndex]}</div>
    </div>
  );
}

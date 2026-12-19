import type { ComponentRenderProps } from '../../react';
import React from 'react';

import type { DividerProps } from '../catalog';

export function Divider({ element }: ComponentRenderProps<DividerProps>) {
  const { label, style: customStyle, className: customClassName } = element.props ?? {};

  if (label) {
    return (
      <div
        className={`flex items-center gap-3 py-1 ${customClassName ?? ''}`}
        style={customStyle as React.CSSProperties | undefined}
      >
        <div className='flex-1 h-[0.5px] bg-black-clear-10-v2' />
        <span className='text-[11px] font-medium leading-4 text-black-clear-35-v2 uppercase tracking-wide'>
          {label}
        </span>
        <div className='flex-1 h-[0.5px] bg-black-clear-10-v2' />
      </div>
    );
  }

  return (
    <div
      className={`h-[0.5px] bg-black-clear-10-v2 my-1 ${customClassName ?? ''}`}
      style={customStyle as React.CSSProperties | undefined}
    />
  );
}

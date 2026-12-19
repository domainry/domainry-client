import type { ComponentRenderProps } from '../../react';
import React from 'react';

import type { BoardProps } from '../catalog';

import { safeChildren } from './shared';

export function Board({ element, children }: ComponentRenderProps<BoardProps>) {
  const { style: customStyle, className: customClassName } = element.props ?? {
    title: 'Tasks',
  };

  return (
    <div
      className={`mx-auto flex w-full max-w-[800px] flex-col gap-4 ${customClassName ?? ''}`}
      style={customStyle as React.CSSProperties | undefined}
    >
      <div className='tf-stagger-enter flex flex-col gap-4'>{safeChildren(children)}</div>
    </div>
  );
}

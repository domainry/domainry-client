import React from 'react';
import type { ComponentRenderProps } from '../../react';

import type { RowProps } from '../catalog';

import { safeChildren } from './shared';

const ALIGN_CLASS_MAP: Record<NonNullable<RowProps['align']>, string> = {
  start: 'items-start',
  center: 'items-center',
  end: 'items-end',
  stretch: 'items-stretch',
};

const JUSTIFY_CLASS_MAP: Record<NonNullable<RowProps['justify']>, string> = {
  start: 'justify-start',
  center: 'justify-center',
  end: 'justify-end',
  between: 'justify-between',
  around: 'justify-around',
};

function getChildStyle(width: string | undefined): React.CSSProperties {
  if (!width) {
    return { minWidth: 0 };
  }

  const fractionMatch = width.trim().match(/^(\d+(?:\.\d+)?)fr$/);
  if (fractionMatch) {
    return { flex: `${fractionMatch[1]} ${fractionMatch[1]} 0%`, minWidth: 0 };
  }

  return { flex: '0 0 auto', width, minWidth: 0 };
}

function getAutoGridColumns(count: number): number {
  if (count <= 1) return 1;
  if (count === 2) return 2;
  if (count === 3) return 3;
  if (count === 4 || count === 5) return 2;
  return 3;
}

export function Row({ element, children }: ComponentRenderProps<RowProps>) {
  const {
    gap = 12,
    align = 'center',
    justify = 'start',
    widths,
    wrap = false,
    style: customStyle,
    className: customClassName,
  } = element.props ?? {};

  const childNodes = React.Children.toArray(safeChildren(children));
  const autoGridColumns = getAutoGridColumns(childNodes.length);

  return (
    <div
      className={
        widths
          ? [
              'flex [&>*]:min-w-0',
              wrap ? 'flex-wrap' : 'flex-nowrap',
              ALIGN_CLASS_MAP[align],
              JUSTIFY_CLASS_MAP[justify],
              customClassName ?? '',
            ].join(' ')
          : ['grid [&>*]:min-w-0', customClassName ?? ''].join(' ')
      }
      style={{
        gap,
        ...(widths ? {} : { gridTemplateColumns: `repeat(${autoGridColumns}, minmax(0, 1fr))` }),
        ...(customStyle as React.CSSProperties | undefined),
      }}
    >
      {widths
        ? childNodes.map((child, index) => (
            <div key={index} style={getChildStyle(widths[index])}>
              {child}
            </div>
          ))
        : childNodes}
    </div>
  );
}

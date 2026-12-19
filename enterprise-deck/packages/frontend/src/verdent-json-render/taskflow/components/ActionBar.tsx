/** @deprecated Use `Row` + `Button` instead. */
import type { ComponentRenderProps } from '../../react';
import React from 'react';

import type { ActionBarProps } from '../catalog';

import { Button } from './Button';

export function ActionBar({ element, spec, emit, on }: ComponentRenderProps<ActionBarProps>) {
  const { actions = [], style: customStyle, className: customClassName } = element.props ?? {};

  if (actions.length === 0) return null;

  return (
    <div
      className={`flex flex-wrap items-center justify-end gap-2 pt-[8px] border-t border-[var(--color-black-clear-4-v2)] ${customClassName ?? ''}`}
      style={customStyle as React.CSSProperties | undefined}
    >
      {actions.map((action, index) => {
        return (
          <Button
            key={`${action.label}-${index}`}
            element={{
              ...element,
              props: {
                label: action.label,
                metadata: action.metadata,
                disabled: action.disabled,
              },
            }}
            spec={spec}
            emit={emit}
            on={on}
          />
        );
      })}
    </div>
  );
}

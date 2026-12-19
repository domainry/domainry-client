import type { ComponentRenderProps } from '../../react';
import React from 'react';

import type { TabPanelProps } from '../catalog';

import { safeChildren } from './shared';

export function TabPanel({ element, children }: ComponentRenderProps<TabPanelProps>) {
  const { style: customStyle, className: customClassName } = element.props ?? { label: '' };
  return (
    <div
      className={`flex flex-col gap-3 ${customClassName ?? ''}`}
      style={customStyle as React.CSSProperties | undefined}
    >
      {safeChildren(children)}
    </div>
  );
}

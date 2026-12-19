import * as DesignIcons from '@verdent/design/icons';
import type { ComponentType } from 'react';

export type BrowserIconComponent = ComponentType<{ size?: number | string; className?: string }>;

export function getOptionalDesignIcon(name: string): BrowserIconComponent | undefined {
  try {
    return (DesignIcons as Record<string, unknown>)[name] as BrowserIconComponent | undefined;
  } catch {
    return undefined;
  }
}

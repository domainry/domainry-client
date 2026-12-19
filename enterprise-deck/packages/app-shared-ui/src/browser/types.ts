import type { ReactNode } from 'react';

export type BrowserViewport = 'desktop' | 'mobile';

export interface BrowserViewportSpec {
  id?: string;
  width: number | null;
  height: number | null;
}

export interface BrowserRoute {
  path: string;
  label: string;
}

export interface BrowserActionNode {
  key: string;
  node: ReactNode;
}

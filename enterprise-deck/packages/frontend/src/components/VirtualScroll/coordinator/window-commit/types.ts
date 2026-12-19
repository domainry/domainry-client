import type { VirtualScrollDirection } from '../../engine/virtualWindowCore';
import type { RenderWindow } from '../types';

export type WindowCommitReason =
  | 'user-scroll'
  | 'force';

export interface ResolveWindowCommitInput {
  committedWindow: RenderWindow;
  visibleRange: RenderWindow | null;
  direction: VirtualScrollDirection;
  reason: WindowCommitReason;
}

export type WindowCommitDecision =
  | { kind: 'commit'; reason: 'empty-committed' | 'visible-outside' | 'near-edge' }
  | { kind: 'hold'; reason: 'visible-covered' }
  | { kind: 'force'; reason: 'explicit-flow' };

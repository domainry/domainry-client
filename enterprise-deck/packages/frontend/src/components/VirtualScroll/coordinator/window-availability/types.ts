import type { RenderWindow } from '../types';

export type WindowAvailability =
  | {
      kind: 'covered';
      desiredWindow: RenderWindow;
      renderWindow: RenderWindow;
    }
  | {
      kind: 'partial';
      desiredWindow: RenderWindow;
      renderWindow: RenderWindow;
    }
  | {
      kind: 'gap';
      desiredWindow: RenderWindow;
      fallbackWindow: RenderWindow | null;
      rangeRequest: RenderWindow;
    };

export interface ResolveWindowAvailabilityInput {
  desiredWindow: RenderWindow;
  loadedRange: RenderWindow;
  committedWindow: RenderWindow | null;
  totalCount: number;
}

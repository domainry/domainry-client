import type { RenderWindow } from '../types';

export type LocateWindowAvailability =
  | {
      kind: 'covered';
      desiredWindow: RenderWindow;
      renderWindow: RenderWindow;
    }
  | {
      kind: 'gap';
      desiredWindow: RenderWindow;
      rangeRequest: RenderWindow;
    }
  | {
      kind: 'invalid';
    };

export interface ResolveLocateWindowAvailabilityInput {
  targetIndex: number;
  desiredWindow: RenderWindow;
  loadedRange: RenderWindow;
  totalCount: number;
}

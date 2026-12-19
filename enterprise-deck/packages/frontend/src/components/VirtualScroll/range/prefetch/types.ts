import type { RenderWindow, VirtualRangeRequest } from '../../types';

export type ScrollDirection = 'up' | 'down' | 'none';

export interface PrefetchPolicyConfig {
  overscanUp: number;
  overscanDown: number;
  prefetchUp: number;
  prefetchDown: number;
  triggerUp: number;
  triggerDown: number;
  prefetchTriggerUpMin: number;
  prefetchTriggerDownMin: number;
  prefetchUpMin: number;
  prefetchDownMin: number;
  prefetchPixelViewportMultiplier: number;
  fastScrollViewportRatio: number;
  fastScrollPrefetchMultiplier: number;
}

export interface ResolvePrefetchRequestInput {
  renderWindow: RenderWindow;
  loadedRange: RenderWindow;
  totalCount: number;
  viewportHeight: number;
  distanceToLoadedStartPx: number;
  scrollDirection: ScrollDirection;
  scrollDeltaPx: number;
  predictedWindow?: RenderWindow;
  gapRequest: VirtualRangeRequest | null;
  config: PrefetchPolicyConfig;
}

export type PrefetchDecision =
  | { kind: 'none' }
  | { kind: 'gap'; request: VirtualRangeRequest; immediate: true }
  | { kind: 'prefetch-before'; request: VirtualRangeRequest; immediate: false }
  | { kind: 'prefetch-after'; request: VirtualRangeRequest; immediate: false };

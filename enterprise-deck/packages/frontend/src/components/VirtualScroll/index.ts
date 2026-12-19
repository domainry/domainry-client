export { ViewportCoordinator } from './coordinator/ViewportCoordinator';
export { DomAdapter } from './dom/DomAdapter';
export type { MeasureCorrection } from './dom/syncMeasure';
export { syncMeasureVisibleItems } from './dom/syncMeasure';
export type { LocateIndexOptions } from './engine/VirtualWindowEngine';
export type { RangeRequestLifecycleState } from './range/RangeRequestLifecycle';
export { getRangeRequestKey, RangeRequestLifecycle } from './range/RangeRequestLifecycle';
export type {
  ResolvedVirtualFeedWindowInput,
  ResolveVirtualFeedWindowInputParams,
  VirtualFeedWindowMode,
} from './range/resolveVirtualFeedWindowInput';
export { resolveVirtualFeedWindowInput } from './range/resolveVirtualFeedWindowInput';
export type {
  ActiveLocateIntent,
  ScrollViewport,
  UseVirtualScrollOptions,
  UseVirtualScrollReturn,
} from './react/useVirtualScroll';
export { useVirtualScroll } from './react/useVirtualScroll';
export type {
  CoordinatorEffect,
  CoordinatorPhase,
  CoordinatorSnapshot,
  ViewportPublicState,
  DomCommitPayload,
  InitialNavigationIntent,
  LocateSettleResult,
  RenderWindow,
  UserScrollIntentSource,
  ViewportTransaction,
  VirtualRangeRequest,
  VirtualRangeRequestReason,
  VirtualRangeRequestResult,
} from './types';

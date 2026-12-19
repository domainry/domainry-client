import type { CoordinatorPhase, PendingFlow } from '../types';

export interface HeightEntry {
  key: string;
  height: number;
  measurementEpoch?: number;
}

export interface PendingViewData {
  totalCount: number;
  keys: string[];
  loadedStart: number;
  loadedEnd: number;
}

export interface PendingViewportMetrics {
  scrollTop: number;
  viewportHeight: number;
  scrollMargin: number;
  bottomMargin: number;
}

export interface PendingInputState {
  viewData: PendingViewData | null;
  viewportMetrics: PendingViewportMetrics | null;
  heightEntries: HeightEntry[];
  trailingHeight: number | null;
}

export interface PendingInputContext {
  phase: CoordinatorPhase;
  hasEffect: boolean;
  flowKind: PendingFlow['kind'];
  heightCompensationOverride?: boolean;
}

export type PendingInputDecision =
  | { kind: 'none' }
  | { kind: 'view-data'; value: PendingViewData }
  | { kind: 'viewport-metrics'; value: PendingViewportMetrics }
  | { kind: 'height-entries'; value: HeightEntry[]; compensate: boolean }
  | { kind: 'trailing-height'; value: number };

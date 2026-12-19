import type { CoordinatorPhase, PendingFlow } from '../types';
import type { HeightEntry } from '../pending-inputs/types';

export type CommitFlowEvent = 'commit-applied' | 'settle-measured' | 'settle-failed';

export interface CommitFlowInput {
  event: CommitFlowEvent;
  pendingFlow: PendingFlow;
  phase: CoordinatorPhase;
  anchorIndex: number;
  measuredEntries: HeightEntry[];
}

export type CommitFlowDecision =
  | { kind: 'none' }
  | {
      kind: 'measure-visible-items';
      reason: 'jump-settle' | 'locate-settle' | 'layout-reconcile';
      anchorIndex: number;
    }
  | { kind: 'apply-measurements'; compensate: boolean; entries: HeightEntry[] }
  | { kind: 'finish-flow' };

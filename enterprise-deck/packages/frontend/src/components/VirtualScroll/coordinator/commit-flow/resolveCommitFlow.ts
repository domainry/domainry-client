import type { CommitFlowDecision, CommitFlowInput } from './types';

export function resolveCommitFlow(input: CommitFlowInput): CommitFlowDecision {
  const flowKind = input.pendingFlow.kind;

  if (input.event === 'settle-failed') {
    return { kind: 'finish-flow' };
  }

  if (
    input.event === 'commit-applied' &&
    input.phase === 'awaiting-position-commit' &&
    (
      flowKind === 'jump-settle' ||
      flowKind === 'locate-settle' ||
      flowKind === 'restore-settle' ||
      flowKind === 'layout-reconcile'
    )
  ) {
    return {
      kind: 'measure-visible-items',
      anchorIndex: input.anchorIndex,
      reason:
        flowKind === 'layout-reconcile'
          ? 'layout-reconcile'
          : flowKind === 'locate-settle'
            ? 'locate-settle'
            : 'jump-settle',
    };
  }

  if (input.event !== 'settle-measured' || input.phase !== 'awaiting-settle-measure') {
    return { kind: 'none' };
  }

  if (
    flowKind !== 'jump-settle' &&
    flowKind !== 'locate-settle' &&
    flowKind !== 'restore-settle' &&
    flowKind !== 'layout-reconcile'
  ) {
    return { kind: 'none' };
  }

  if (input.measuredEntries.length === 0) {
    return { kind: 'finish-flow' };
  }

  return {
    kind: 'apply-measurements',
    compensate: flowKind === 'jump-settle',
    entries: input.measuredEntries,
  };
}

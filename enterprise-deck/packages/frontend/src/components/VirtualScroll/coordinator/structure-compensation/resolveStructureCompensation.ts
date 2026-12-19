import type {
  ScrollCommand,
  StructureChangeFact,
} from '../../engine/VirtualWindowEngine';

export interface ResolveStructureCompensationInput {
  fact: StructureChangeFact;
}

export type StructureCompensationDecision =
  | { kind: 'none' }
  | { kind: 'scroll'; command: ScrollCommand };

export function resolveStructureCompensation(
  input: ResolveStructureCompensationInput,
): StructureCompensationDecision {
  const { fact } = input;
  if (!fact.structureChanged) return { kind: 'none' };

  if (fact.isPinnedToBottom) {
    return {
      kind: 'scroll',
      command: {
        kind: 'absolute',
        scrollTop: fact.bottomScrollTop,
        guardFrames: 2,
        reason: 'bottom-stick',
      },
    };
  }

  if (!fact.anchorPreserved || fact.anchorDelta === 0) {
    return { kind: 'none' };
  }

  return {
    kind: 'scroll',
    command: {
      kind: 'delta',
      deltaScrollTop: fact.anchorDelta,
      guardFrames: 1,
      reason: 'structure-compensate',
    },
  };
}

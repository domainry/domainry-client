import { describe, expect, it } from 'vitest';

import type { StructureChangeFact } from '../../engine/VirtualWindowEngine';
import { resolveStructureCompensation } from './resolveStructureCompensation';

function makeFact(overrides: Partial<StructureChangeFact> = {}): StructureChangeFact {
  return {
    structureChanged: true,
    isPinnedToBottom: false,
    anchorPreserved: true,
    anchorDelta: 120,
    totalHeight: 1000,
    bottomScrollTop: 700,
    ...overrides,
  };
}

describe('resolveStructureCompensation', () => {
  it('does not scroll when structure is unchanged', () => {
    expect(
      resolveStructureCompensation({
        fact: makeFact({ structureChanged: false }),
      }),
    ).toEqual({ kind: 'none' });
  });

  it('does not compensate when the anchor item was not preserved', () => {
    expect(
      resolveStructureCompensation({
        fact: makeFact({ anchorPreserved: false, anchorDelta: 240 }),
      }),
    ).toEqual({ kind: 'none' });
  });

  it('emits prepend compensation for a preserved anchor', () => {
    expect(
      resolveStructureCompensation({
        fact: makeFact({ anchorDelta: 240 }),
      }),
    ).toEqual({
      kind: 'scroll',
      command: {
        kind: 'delta',
        deltaScrollTop: 240,
        guardFrames: 1,
        reason: 'structure-compensate',
      },
    });
  });

  it('keeps bottom sticky independently from element anchor preservation', () => {
    expect(
      resolveStructureCompensation({
        fact: makeFact({ isPinnedToBottom: true, bottomScrollTop: 960 }),
      }),
    ).toEqual({
      kind: 'scroll',
      command: {
        kind: 'absolute',
        scrollTop: 960,
        guardFrames: 2,
        reason: 'bottom-stick',
      },
    });
  });
});

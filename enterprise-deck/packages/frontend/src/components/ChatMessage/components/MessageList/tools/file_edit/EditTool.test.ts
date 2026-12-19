import { describe, expect, it } from 'vitest';

import { computeEditDiff } from './EditTool';

describe('computeEditDiff', () => {
  it('counts streamed new content before old content arrives', () => {
    expect(computeEditDiff(undefined, 'first\nsecond\n')).toEqual({
      insertions: 2,
      deletions: 0,
    });
  });

  it('recalculates the real diff after old content arrives', () => {
    expect(computeEditDiff('first\noriginal\n', 'first\nupdated\n')).toEqual({
      insertions: 1,
      deletions: 1,
    });
  });
});

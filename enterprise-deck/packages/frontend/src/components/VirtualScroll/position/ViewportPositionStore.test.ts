import { describe, expect, it } from 'vitest';
import { ViewportPositionStore } from './ViewportPositionStore';

describe('ViewportPositionStore', () => {
  it('does not let an older viewport cleanup overwrite a newer snapshot', () => {
    const store = new ViewportPositionStore();
    store.save('manager:a', 2, {
      measuredHeights: new Map([['turn-2', 200]]),
      position: {
        kind: 'anchor',
        turnKey: 'turn-2',
        globalIndex: 2,
        offsetFromTop: 40,
      },
    });

    expect(
      store.save('manager:a', 1, {
        measuredHeights: new Map(),
        position: { kind: 'bottom' },
      }),
    ).toBe(false);
    expect(store.read('manager:a')?.position).toMatchObject({
      kind: 'anchor',
      turnKey: 'turn-2',
    });
  });

  it('returns an immutable snapshot copy', () => {
    const store = new ViewportPositionStore();
    store.save('manager:a', 1, {
      measuredHeights: new Map([['turn-1', 100]]),
      position: { kind: 'bottom' },
    });

    const first = store.read('manager:a');
    first?.measuredHeights.set('turn-1', 999);

    expect(store.read('manager:a')?.measuredHeights.get('turn-1')).toBe(100);
  });
});
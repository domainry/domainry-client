import { describe, expect, it, vi } from 'vitest';

import type { VirtualWindowEngine } from '../engine/VirtualWindowEngine';
import { syncMeasureVisibleItems } from './syncMeasure';

function createMockEngine(
  itemHeights: Record<string, number>,
  itemIndices: Record<string, number>,
): VirtualWindowEngine {
  return {
    getItemHeight: vi.fn((key: string) => itemHeights[key] ?? null),
    getItemIndex: vi.fn((key: string) => itemIndices[key] ?? -1),
  } as unknown as VirtualWindowEngine;
}

function createMockContentWrapper(items: Array<{ key: string; offsetHeight: number }>): HTMLElement {
  const children: HTMLElement[] = items.map(({ key, offsetHeight }) => {
    const el = {
      getAttribute: (attr: string) => (attr === 'data-turn-key' ? key : null),
      offsetHeight,
    } as unknown as HTMLElement;
    return el;
  });

  return {
    children: {
      length: children.length,
      [Symbol.iterator]: function* () {
        for (const child of children) yield child;
      },
      ...Object.fromEntries(children.map((c, i) => [i, c])),
    },
  } as unknown as HTMLElement;
}

describe('syncMeasureVisibleItems', () => {
  it('returns no entries when cached heights match DOM', () => {
    const engine = createMockEngine(
      { 'turn-1': 100, 'turn-2': 200 },
      { 'turn-1': 0, 'turn-2': 1 },
    );
    const wrapper = createMockContentWrapper([
      { key: 'turn-1', offsetHeight: 100 },
      { key: 'turn-2', offsetHeight: 200 },
    ]);

    const result = syncMeasureVisibleItems(wrapper, engine, 2);
    expect(result.entries).toHaveLength(0);
  });

  it('detects height differences for visible items', () => {
    const engine = createMockEngine(
      { 'turn-1': 100, 'turn-2': 200, 'turn-3': 150 },
      { 'turn-1': 0, 'turn-2': 1, 'turn-3': 2 },
    );
    const wrapper = createMockContentWrapper([
      { key: 'turn-1', offsetHeight: 120 }, // +20 above anchor
      { key: 'turn-2', offsetHeight: 250 }, // +50 above anchor
      { key: 'turn-3', offsetHeight: 180 }, // +30 but AT anchor, not above
    ]);

    // Anchor is at index 2 (turn-3)
    const result = syncMeasureVisibleItems(wrapper, engine, 2);
    expect(result.entries).toHaveLength(3);
    expect(result.entries).toEqual(
      expect.arrayContaining([
        { key: 'turn-1', height: 120 },
        { key: 'turn-2', height: 250 },
        { key: 'turn-3', height: 180 },
      ]),
    );
  });

  it('includes changed items at or below anchor', () => {
    const engine = createMockEngine(
      { 'turn-1': 100, 'turn-2': 200 },
      { 'turn-1': 0, 'turn-2': 1 },
    );
    const wrapper = createMockContentWrapper([
      { key: 'turn-1', offsetHeight: 100 }, // no diff
      { key: 'turn-2', offsetHeight: 250 }, // +50 but is anchor
    ]);

    // Anchor is at index 1 (turn-2)
    const result = syncMeasureVisibleItems(wrapper, engine, 1);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]).toEqual({ key: 'turn-2', height: 250 });
  });

  it('skips elements without data-turn-key', () => {
    const engine = createMockEngine(
      { 'turn-1': 100 },
      { 'turn-1': 0 },
    );
    const items = [
      { key: '', offsetHeight: 50 }, // no key (like leading content)
      { key: 'turn-1', offsetHeight: 100 },
    ];
    // Override getAttribute to return null for empty key
    const children = items.map(({ key, offsetHeight }) => ({
      getAttribute: (attr: string) => (attr === 'data-turn-key' && key ? key : null),
      offsetHeight,
    }));
    const wrapper = {
      children: {
        length: children.length,
        ...Object.fromEntries(children.map((c, i) => [i, c])),
      },
    } as unknown as HTMLElement;

    const result = syncMeasureVisibleItems(wrapper, engine, 1);
    expect(result.entries).toHaveLength(0);
  });

  it('includes rendered items without cached heights', () => {
    const engine = createMockEngine(
      {}, // no cached heights
      { 'turn-1': 0 },
    );
    const wrapper = createMockContentWrapper([
      { key: 'turn-1', offsetHeight: 150 },
    ]);

    const result = syncMeasureVisibleItems(wrapper, engine, 1);
    expect(result.entries).toEqual([{ key: 'turn-1', height: 150 }]);
  });
});

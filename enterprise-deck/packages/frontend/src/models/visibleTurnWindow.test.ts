import { describe, expect, it } from 'vitest';
import type { ChatTurnData } from '@verdent/shared';
import { projectVisibleWindow } from './visibleTurnWindow';

function makeTurn(id: number, hidden = false): ChatTurnData & { _hidden?: boolean } {
  return {
    userMessageId: id,
    userMessage: { content: [{ content: [{ type: 'text', text: `msg-${id}` }] }] },
    _hidden: hidden,
  } as unknown as ChatTurnData & { _hidden?: boolean };
}

const isHidden = (turn: ChatTurnData) => (turn as unknown as { _hidden?: boolean })._hidden === true;
const neverHidden = () => false;
const alwaysHidden = () => true;

describe('projectVisibleWindow', () => {
  it('case 1: all visible (no hidden)', () => {
    const turns = [makeTurn(1), makeTurn(2), makeTurn(3)];
    const result = projectVisibleWindow(
      { turns, loadedStartIndex: 5, totalTurnCount: 20 },
      neverHidden,
    );
    expect(result).toEqual({
      turns,
      loadedStartIndex: 5,
      loadedEndIndex: 8,
      totalTurnCount: 20,
    });
  });

  it('case 2: all hidden', () => {
    const turns = [makeTurn(1, true), makeTurn(2, true), makeTurn(3, true)];
    const result = projectVisibleWindow(
      { turns, loadedStartIndex: 0, totalTurnCount: 10 },
      alwaysHidden,
    );
    expect(result).toEqual({
      turns: [],
      loadedStartIndex: 0,
      loadedEndIndex: 0,
      totalTurnCount: 7,
    });
  });

  it('case 3: head hidden', () => {
    const turns = [makeTurn(1, true), makeTurn(2), makeTurn(3)];
    const result = projectVisibleWindow(
      { turns, loadedStartIndex: 3, totalTurnCount: 15 },
      isHidden,
    );
    expect(result).toEqual({
      turns: [turns[1], turns[2]],
      loadedStartIndex: 3,
      loadedEndIndex: 5,
      totalTurnCount: 14,
    });
  });

  it('case 4: tail hidden', () => {
    const turns = [makeTurn(1), makeTurn(2), makeTurn(3, true)];
    const result = projectVisibleWindow(
      { turns, loadedStartIndex: 0, totalTurnCount: 10 },
      isHidden,
    );
    expect(result).toEqual({
      turns: [turns[0], turns[1]],
      loadedStartIndex: 0,
      loadedEndIndex: 2,
      totalTurnCount: 9,
    });
  });

  it('case 5: mixed hidden in middle', () => {
    const turns = [makeTurn(1), makeTurn(2, true), makeTurn(3), makeTurn(4, true), makeTurn(5)];
    const result = projectVisibleWindow(
      { turns, loadedStartIndex: 10, totalTurnCount: 50 },
      isHidden,
    );
    expect(result).toEqual({
      turns: [turns[0], turns[2], turns[4]],
      loadedStartIndex: 10,
      loadedEndIndex: 13,
      totalTurnCount: 48,
    });
  });

  it('case 6: empty turns array', () => {
    const result = projectVisibleWindow(
      { turns: [], loadedStartIndex: 0, totalTurnCount: 0 },
      alwaysHidden,
    );
    expect(result).toEqual({
      turns: [],
      loadedStartIndex: 0,
      loadedEndIndex: 0,
      totalTurnCount: 0,
    });
  });

  it('case 7: loadedStartIndex > 0 (window in middle of history)', () => {
    const turns = [makeTurn(1), makeTurn(2, true), makeTurn(3)];
    const result = projectVisibleWindow(
      { turns, loadedStartIndex: 20, totalTurnCount: 100 },
      isHidden,
    );
    expect(result).toEqual({
      turns: [turns[0], turns[2]],
      loadedStartIndex: 20,
      loadedEndIndex: 22,
      totalTurnCount: 99,
    });
  });

  it('case 8: totalTurnCount === loadedEnd (already at bottom)', () => {
    const turns = [makeTurn(1), makeTurn(2), makeTurn(3, true)];
    const result = projectVisibleWindow(
      { turns, loadedStartIndex: 0, totalTurnCount: 3 },
      isHidden,
    );
    expect(result).toEqual({
      turns: [turns[0], turns[1]],
      loadedStartIndex: 0,
      loadedEndIndex: 2,
      totalTurnCount: 2,
    });
  });

  it('case 9: isHidden is idempotent - repeated calls yield same result', () => {
    const turns = [makeTurn(1), makeTurn(2, true), makeTurn(3)];
    const raw = { turns, loadedStartIndex: 5, totalTurnCount: 30 };
    const result1 = projectVisibleWindow(raw, isHidden);
    const result2 = projectVisibleWindow(raw, isHidden);
    expect(result1).toEqual(result2);
  });

  it('case 10: hiddenCount=0 returns original turns reference', () => {
    const turns = [makeTurn(1), makeTurn(2)];
    const result = projectVisibleWindow(
      { turns, loadedStartIndex: 0, totalTurnCount: 5 },
      neverHidden,
    );
    expect(result.turns).toBe(turns);
  });

  it('case 11: totalTurnCount < loaded turns length (abnormal defensive)', () => {
    const turns = [makeTurn(1), makeTurn(2, true), makeTurn(3)];
    const result = projectVisibleWindow(
      { turns, loadedStartIndex: 0, totalTurnCount: 2 },
      isHidden,
    );
    // totalTurnCount: max(2 - 1, 0 + 2) = max(1, 2) = 2
    expect(result).toEqual({
      turns: [turns[0], turns[2]],
      loadedStartIndex: 0,
      loadedEndIndex: 2,
      totalTurnCount: 2,
    });
  });
});

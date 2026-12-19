import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LocateIndexOptions } from '@/components/VirtualScroll';
import { FeedLocateController } from './FeedLocateController';
import type { FeedLocateExecutionRequest } from './types';

const mockState = vi.hoisted(() => ({
  getFeedSearchOccurrenceRange: vi.fn(),
  computeScrollDeltaForRange: vi.fn(),
}));

vi.mock('./feedSearchDom', () => ({
  getFeedSearchOccurrenceRange: mockState.getFeedSearchOccurrenceRange,
  computeScrollDeltaForRange: mockState.computeScrollDeltaForRange,
}));

function occurrenceRequest(overrides: Partial<FeedLocateExecutionRequest> = {}): FeedLocateExecutionRequest {
  return {
    kind: 'occurrence',
    key: 1,
    index: 0,
    messageId: 101,
    searchMatch: {
      messageId: 101,
      role: 'user',
      query: 'hello',
      occurrenceIndex: 0,
    },
    ...overrides,
  } as FeedLocateExecutionRequest;
}

function baseFacts(
  overrides: Partial<Parameters<FeedLocateController<FeedLocateExecutionRequest>['updateFacts']>[0]> = {},
) {
  return {
    request: occurrenceRequest(),
    scrollerId: 'chat-root-scroller',
    loadedStart: 0,
    loadedEnd: 1,
    windowStart: 0,
    windowEnd: 1,
    isSettled: true,
    locateToIndex: vi.fn<(index: number, offsetOrOptions?: number | LocateIndexOptions) => void>(),
    requestOccurrenceCorrection: vi.fn<(scrollTop: number) => void>(),
    onComplete: vi.fn(),
    onFailed: vi.fn(),
    ...overrides,
  };
}

describe('FeedLocateController', () => {
  let scroller: HTMLDivElement;
  let rafCallbacks: FrameRequestCallback[];

  function flushFrame(index: number) {
    const callback = rafCallbacks[index];
    if (!callback) throw new Error(`expected frame ${index}`);
    callback(index);
  }

  beforeEach(() => {
    mockState.getFeedSearchOccurrenceRange.mockReset();
    mockState.computeScrollDeltaForRange.mockReset();
    rafCallbacks = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
      rafCallbacks.push(callback);
      return rafCallbacks.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);

    scroller = document.createElement('div');
    scroller.id = 'chat-root-scroller';
    scroller.getBoundingClientRect = () =>
      ({ top: 0, bottom: 100, width: 100, height: 100 }) as DOMRect;
    const target = document.createElement('div');
    target.setAttribute('data-feed-search-text', '');
    target.setAttribute('data-feed-message-id', '101');
    target.setAttribute('data-feed-role', 'user');
    target.getBoundingClientRect = () =>
      ({ top: 20, bottom: 60, width: 100, height: 40 }) as DOMRect;
    scroller.appendChild(target);
    const turn = document.createElement('div');
    turn.setAttribute('data-turn-key', 'turn-0');
    turn.getBoundingClientRect = () =>
      ({ top: 20, bottom: 60, width: 100, height: 40 }) as DOMRect;
    scroller.appendChild(turn);
    document.body.appendChild(scroller);
  });

  afterEach(() => {
    scroller.remove();
    vi.restoreAllMocks();
  });

  it('turn locate only launches once and does not request occurrence correction', () => {
    const controller = new FeedLocateController<FeedLocateExecutionRequest>();
    const facts = baseFacts({
      request: { kind: 'turn', key: 2, index: 0, turnKey: 'turn-0', messageId: 101 },
      windowEnd: 0,
    });

    controller.updateFacts(facts);
    flushFrame(0);
    controller.updateFacts({ ...facts, windowEnd: 1 });
    flushFrame(1);

    expect(facts.locateToIndex).toHaveBeenCalledTimes(1);
    expect(facts.locateToIndex).toHaveBeenCalledWith(0, undefined);
    expect(facts.requestOccurrenceCorrection).not.toHaveBeenCalled();
    expect(facts.onComplete).toHaveBeenCalledWith({ key: 2, status: 'completed' });
  });

  it('completes without relaunching when the turn was already positioned by virtual scroll', () => {
    const controller = new FeedLocateController<FeedLocateExecutionRequest>();
    const facts = baseFacts({
      request: { kind: 'turn', key: 4, index: 0, turnKey: 'turn-0', messageId: 101 },
    });

    controller.updateFacts(facts);
    flushFrame(0);

    expect(facts.locateToIndex).not.toHaveBeenCalled();
    expect(facts.onComplete).toHaveBeenCalledWith({ key: 4, status: 'completed' });
  });

  it('waits until the requested index is loaded and settled before locating', () => {
    const controller = new FeedLocateController<FeedLocateExecutionRequest>();
    const facts = baseFacts({
      request: occurrenceRequest({ index: 41, scroll: { offset: 120 } }),
      loadedStart: 0,
      loadedEnd: 20,
      windowStart: 0,
      windowEnd: 20,
    });

    controller.updateFacts(facts);
    expect(facts.locateToIndex).not.toHaveBeenCalled();

    controller.updateFacts({ ...facts, loadedStart: 40, loadedEnd: 80, isSettled: false });
    expect(facts.locateToIndex).not.toHaveBeenCalled();

    controller.updateFacts({ ...facts, loadedStart: 40, loadedEnd: 80, isSettled: true });
    flushFrame(0);
    expect(facts.locateToIndex).toHaveBeenCalledWith(41, { offset: 120 });
  });

  it('coalesces repeated facts updates into one controller tick', () => {
    const controller = new FeedLocateController<FeedLocateExecutionRequest>();
    const facts = baseFacts({
      request: occurrenceRequest({ index: 41, scroll: { offset: 120 } }),
      loadedStart: 0,
      loadedEnd: 20,
      windowStart: 0,
      windowEnd: 20,
    });

    controller.updateFacts(facts);
    controller.updateFacts({ ...facts, loadedStart: 10, loadedEnd: 30 });
    controller.updateFacts({ ...facts, loadedStart: 40, loadedEnd: 80 });

    expect(rafCallbacks).toHaveLength(1);

    flushFrame(0);
    expect(facts.locateToIndex).toHaveBeenCalledWith(41, { offset: 120 });
  });

  it('occurrence locate commits at most one final correction', () => {
    const controller = new FeedLocateController<FeedLocateExecutionRequest>();
    mockState.getFeedSearchOccurrenceRange.mockReturnValue({
      getBoundingClientRect: () => ({ top: -200, bottom: -180, width: 20, height: 20 }),
    });
    mockState.computeScrollDeltaForRange
      .mockReturnValueOnce(-224)
      .mockReturnValueOnce(-96)
      .mockReturnValue(0);
    const facts = baseFacts({ windowEnd: 0 });

    controller.updateFacts(facts);
    flushFrame(0);
    controller.updateFacts({ ...facts, windowEnd: 1 });
    flushFrame(1);
    expect(facts.requestOccurrenceCorrection).toHaveBeenCalledWith(-224);

    scroller.scrollTop = 100;
    flushFrame(2);

    expect(facts.requestOccurrenceCorrection).toHaveBeenCalledTimes(1);
    expect(facts.onFailed).toHaveBeenCalledWith({
      key: 1,
      status: 'failed',
      reason: 'target-not-visible',
    });
  });

  it('waits for target DOM mutation before completing turn locate', async () => {
    const controller = new FeedLocateController<FeedLocateExecutionRequest>();
    const facts = baseFacts({
      request: { kind: 'turn', key: 3, index: 0, turnKey: 'missing-turn', messageId: 101 },
    });

    controller.updateFacts(facts);
    flushFrame(0);

    expect(facts.onComplete).not.toHaveBeenCalled();

    const turn = document.createElement('div');
    turn.setAttribute('data-turn-key', 'missing-turn');
    turn.getBoundingClientRect = () =>
      ({ top: 20, bottom: 60, width: 100, height: 40 }) as DOMRect;
    scroller.appendChild(turn);
    await Promise.resolve();
    flushFrame(1);

    expect(facts.onComplete).toHaveBeenCalledWith({ key: 3, status: 'completed' });
  });

  it('superseded request ignores late frames from the old generation', () => {
    const controller = new FeedLocateController<FeedLocateExecutionRequest>();
    const firstFacts = baseFacts({
      request: { kind: 'turn', key: 10, index: 0, turnKey: 'missing-turn', messageId: 101 },
      windowEnd: 0,
    });
    const secondFacts = baseFacts({
      request: { kind: 'turn', key: 11, index: 0, turnKey: 'turn-0', messageId: 101 },
    });

    controller.updateFacts(firstFacts);
    flushFrame(0);
    controller.updateFacts(secondFacts);
    flushFrame(1);
    flushFrame(2);

    expect(firstFacts.onComplete).not.toHaveBeenCalled();
    expect(firstFacts.onFailed).not.toHaveBeenCalled();
    expect(secondFacts.onComplete).toHaveBeenCalledWith({ key: 11, status: 'completed' });
  });

  it('dispose cancels pending side effects', () => {
    const controller = new FeedLocateController<FeedLocateExecutionRequest>();
    const facts = baseFacts({
      request: { kind: 'turn', key: 12, index: 0, turnKey: 'missing-turn', messageId: 101 },
    });

    controller.updateFacts(facts);
    flushFrame(0);
    controller.dispose();
    const turn = document.createElement('div');
    turn.setAttribute('data-turn-key', 'missing-turn');
    scroller.appendChild(turn);

    expect(facts.onComplete).not.toHaveBeenCalled();
    expect(facts.onFailed).not.toHaveBeenCalled();
  });
});

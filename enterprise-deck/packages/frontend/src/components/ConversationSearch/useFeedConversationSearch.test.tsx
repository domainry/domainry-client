import type { FeedMessageSearchResult } from '@verdent/core/repositories/ConversationMessageRepository';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useFeedConversationSearch } from './useFeedConversationSearch';
import type { FeedSearchOccurrenceContext } from './useFeedConversationSearch';

const mockState = vi.hoisted(() => ({
  commandHandler: null as (() => void) | null,
  logFeedSearchClick: vi.fn(),
  logFeedSearchDisplay: vi.fn(),
  searchFeedMessages: vi.fn(),
}));

vi.mock('../../models/AppController', () => ({
  appController: {
    shortcut: {
      listenCommand: vi.fn((_command: string, handler: () => void) => {
        mockState.commandHandler = handler;
        return () => {
          if (mockState.commandHandler === handler) mockState.commandHandler = null;
        };
      }),
    },
  },
}));

vi.mock('../../services/IPCService', () => ({
  ipcService: {
    sessions: {
      searchFeedMessages: mockState.searchFeedMessages,
    },
  },
}));

vi.mock('./logSearchTelemetry', () => ({
  logFeedSearchClick: mockState.logFeedSearchClick,
  logFeedSearchDisplay: mockState.logFeedSearchDisplay,
  mapTelemetryPageToFeedSearchPage: vi.fn(() => 'manager'),
}));

const TEST_SESSION = { id: 'session-1' } as never;
const TEST_SCOPE = { type: 'manager-main' as const, managerSessionId: 'session-1' };

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
}

function result(messageId: number): FeedMessageSearchResult {
  return {
    msgId: messageId,
    role: 'user',
    matchedText: 'hello',
    matchRanges: [{ start: 0, end: 5 }],
    timestamp: null,
  };
}

type SearchState = ReturnType<typeof useFeedConversationSearch>;

function Harness({
  locateOccurrence,
  onState,
  transport,
}: {
  locateOccurrence?: Parameters<typeof useFeedConversationSearch>[0]['locateOccurrence'];
  onState: (state: SearchState) => void;
  transport?: Parameters<typeof useFeedConversationSearch>[0]['transport'];
}) {
  const state = useFeedConversationSearch({
    session: TEST_SESSION,
    scope: TEST_SCOPE,
    transport,
    locateOccurrence,
  });
  onState(state);
  return null;
}

describe('useFeedConversationSearch', () => {
  let container: HTMLDivElement;
  let root: Root;

  async function openAndSearch(states: SearchState[], query = 'hello') {
    await act(async () => {
      mockState.commandHandler?.();
    });
    await act(async () => {
      states.at(-1)?.setQuery(query);
    });
    await act(async () => {
      vi.advanceTimersByTime(180);
      await Promise.resolve();
      await Promise.resolve();
    });
  }

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    mockState.commandHandler = null;
    mockState.logFeedSearchClick.mockReset();
    mockState.logFeedSearchDisplay.mockReset();
    mockState.searchFeedMessages.mockReset();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.useRealTimers();
  });

  it('keeps highlighted occurrence empty until the latest locate completes', async () => {
    const firstLocate = deferred();
    const locateOccurrence = vi
      .fn<(context: FeedSearchOccurrenceContext) => Promise<void>>()
      .mockReturnValue(firstLocate.promise);
    mockState.searchFeedMessages.mockResolvedValue([result(1)]);
    const states: SearchState[] = [];

    await act(async () => {
      root.render(<Harness locateOccurrence={locateOccurrence} onState={state => states.push(state)} />);
    });
    await openAndSearch(states);

    expect(locateOccurrence).toHaveBeenCalledWith({
      result: result(1),
      query: 'hello',
      occurrenceIndex: 0,
    });
    expect(states.at(-1)?.highlightedOccurrence).toBeNull();
    expect(states.at(-1)?.locateStatus).toBe('locating');

    await act(async () => {
      firstLocate.resolve();
      await firstLocate.promise;
      await Promise.resolve();
    });

    expect(states.at(-1)?.highlightedOccurrence).toEqual({
      result: result(1),
      occurrenceIndex: 0,
    });
    expect(states.at(-1)?.locateRefreshKey).toBe(1);
    expect(states.at(-1)?.locateStatus).toBe('completed');
  });

  it('does not let an older locate completion publish after selection changes', async () => {
    const firstLocate = deferred();
    const secondLocate = deferred();
    const locateOccurrence = vi
      .fn<(context: FeedSearchOccurrenceContext) => Promise<void>>()
      .mockReturnValueOnce(firstLocate.promise)
      .mockReturnValueOnce(secondLocate.promise);
    mockState.searchFeedMessages.mockResolvedValue([result(1), result(2)]);
    const states: SearchState[] = [];

    await act(async () => {
      root.render(<Harness locateOccurrence={locateOccurrence} onState={state => states.push(state)} />);
    });
    await openAndSearch(states);

    await act(async () => {
      states.at(-1)?.moveSelection(1);
    });

    await act(async () => {
      firstLocate.resolve();
      await firstLocate.promise;
      await Promise.resolve();
    });

    expect(states.at(-1)?.highlightedOccurrence).toBeNull();

    await act(async () => {
      secondLocate.resolve();
      await secondLocate.promise;
      await Promise.resolve();
    });

    expect(states.at(-1)?.highlightedOccurrence).toEqual({
      result: result(2),
      occurrenceIndex: 0,
    });
  });

  it('does not publish highlighted occurrence after a failed locate', async () => {
    const locateOccurrence = vi.fn(() => ({ status: 'failed' as const }));
    mockState.searchFeedMessages.mockResolvedValue([result(1)]);
    const states: SearchState[] = [];

    await act(async () => {
      root.render(<Harness locateOccurrence={locateOccurrence} onState={state => states.push(state)} />);
    });
    await openAndSearch(states);
    await act(async () => {
      await Promise.resolve();
    });

    expect(states.at(-1)?.highlightedOccurrence).toBeNull();
    expect(states.at(-1)?.locateStatus).toBe('failed');
    expect(states.at(-1)?.locateRefreshKey).toBe(0);
  });

  it('clears highlighted occurrence when query changes', async () => {
    const locateOccurrence = vi.fn(() => Promise.resolve());
    mockState.searchFeedMessages.mockResolvedValue([result(1)]);
    const states: SearchState[] = [];

    await act(async () => {
      root.render(<Harness locateOccurrence={locateOccurrence} onState={state => states.push(state)} />);
    });
    await openAndSearch(states);
    await act(async () => {
      await Promise.resolve();
    });

    expect(states.at(-1)?.highlightedOccurrence).not.toBeNull();

    await act(async () => {
      states.at(-1)?.setQuery('world');
    });

    expect(states.at(-1)?.highlightedOccurrence).toBeNull();
  });

  it('keeps search selection behavior when locateOccurrence is omitted', async () => {
    mockState.searchFeedMessages.mockResolvedValue([result(1)]);
    const states: SearchState[] = [];

    await act(async () => {
      root.render(<Harness onState={state => states.push(state)} />);
    });
    await openAndSearch(states);

    expect(states.at(-1)?.activeOccurrence).toEqual({
      result: result(1),
      occurrenceIndex: 0,
    });
    expect(states.at(-1)?.highlightedOccurrence).toBeNull();
    expect(states.at(-1)?.locateStatus).toBe('idle');
  });

  it('uses the source-specific transport for feed search', async () => {
    const searchFeedMessages = vi.fn().mockResolvedValue([result(1), result(2)]);
    const transport = { sessions: { searchFeedMessages } } as never;
    const states: SearchState[] = [];

    await act(async () => {
      root.render(<Harness transport={transport} onState={state => states.push(state)} />);
    });
    await openAndSearch(states);

    expect(searchFeedMessages).toHaveBeenCalledWith({
      scope: TEST_SCOPE,
      query: 'hello',
      limit: 200,
    });
    expect(mockState.searchFeedMessages).not.toHaveBeenCalled();
    expect(states.at(-1)?.resultLabel).toBe('1/2 results');
  });
});

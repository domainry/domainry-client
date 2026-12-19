import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FeedLocateExecutionRequest } from './types';
import { useFeedLocateExecution } from './useFeedLocateExecution';

const mockState = vi.hoisted(() => ({
  updateFacts: vi.fn(),
  dispose: vi.fn(),
  constructors: vi.fn(),
}));

vi.mock('./FeedLocateController', () => ({
  FeedLocateController: vi.fn().mockImplementation(() => {
    mockState.constructors();
    return {
      updateFacts: mockState.updateFacts,
      dispose: mockState.dispose,
    };
  }),
}));

const request: FeedLocateExecutionRequest = {
  kind: 'turn',
  key: 1,
  index: 0,
  messageId: 101,
};

function Harness({
  requestValue,
  isSettled,
}: {
  requestValue?: FeedLocateExecutionRequest;
  isSettled: boolean;
}) {
  useFeedLocateExecution({
    request: requestValue,
    scrollerId: 'chat-root-scroller',
    loadedStart: 0,
    loadedEnd: 1,
    windowStart: 0,
    windowEnd: 1,
    isSettled,
    locateToIndex: vi.fn(),
    requestOccurrenceCorrection: vi.fn(),
    onComplete: vi.fn(),
    onFailed: vi.fn(),
  });
  return null;
}

describe('useFeedLocateExecution', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('creates one controller and passes facts updates to it', async () => {
    await act(async () => {
      root.render(<Harness requestValue={request} isSettled={false} />);
    });
    await act(async () => {
      root.render(<Harness requestValue={request} isSettled />);
    });

    expect(mockState.constructors).toHaveBeenCalledTimes(1);
    expect(mockState.updateFacts).toHaveBeenCalledTimes(2);
    expect(mockState.updateFacts).toHaveBeenLastCalledWith(
      expect.objectContaining({
        request,
        isSettled: true,
        loadedStart: 0,
        loadedEnd: 1,
      }),
    );
  });

  it('disposes the controller on unmount', async () => {
    await act(async () => {
      root.render(<Harness requestValue={request} isSettled />);
    });
    await act(async () => {
      root.unmount();
    });

    expect(mockState.dispose).toHaveBeenCalledTimes(1);
  });
});

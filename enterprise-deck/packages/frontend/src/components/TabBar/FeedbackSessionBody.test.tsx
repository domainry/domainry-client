import { makeAutoObservable, runInAction } from 'mobx';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  buildContext: vi.fn(),
  scopeState: { key: 'scope:first' },
}));

vi.mock('./feedbackSessionContext', () => ({
  buildFeedbackSessionContext: mocks.buildContext,
  getFeedbackScopeKey: () => mocks.scopeState.key,
}));

vi.mock('./FeedbackBody', () => ({
  FeedbackBody: ({ sessionContext }: { sessionContext: { sessionId?: string } }) => (
    <span>{sessionContext.sessionId}</span>
  ),
}));

import { FeedbackSessionBody } from './FeedbackSessionBody';

makeAutoObservable(mocks.scopeState);

const feedbackContext = (scopeKey: string, sessionId?: string, isContextReady = true) => ({
  scopeKey,
  sessionId,
  isContextReady,
});

describe('FeedbackSessionBody', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mocks.buildContext.mockReset();
    runInAction(() => {
      mocks.scopeState.key = 'scope:first';
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('captures a hydrated context once per mounted open cycle', () => {
    mocks.buildContext.mockReturnValue(feedbackContext('scope:first', undefined, false));
    act(() => root.render(<FeedbackSessionBody onClose={vi.fn()} />));

    mocks.buildContext.mockReturnValue(feedbackContext('scope:first', 'first-session'));
    act(() => root.render(<FeedbackSessionBody onClose={vi.fn()} />));
    expect(container.textContent).toBe('first-session');

    mocks.buildContext.mockReturnValue(feedbackContext('scope:first', 'ignored-session'));
    act(() => root.render(<FeedbackSessionBody onClose={vi.fn()} />));
    expect(container.textContent).toBe('first-session');

    act(() => root.unmount());
    root = createRoot(container);
    runInAction(() => {
      mocks.scopeState.key = 'scope:second';
    });
    mocks.buildContext.mockReturnValue(feedbackContext('scope:second', 'second-session'));
    act(() => root.render(<FeedbackSessionBody onClose={vi.fn()} />));

    expect(container.textContent).toBe('second-session');
  });

  it('closes and hides the feedback body when the visible session scope changes', () => {
    const onClose = vi.fn();
    mocks.buildContext.mockReturnValue(feedbackContext('scope:first', 'first-session'));
    act(() => root.render(<FeedbackSessionBody onClose={onClose} />));

    act(() => {
      runInAction(() => {
        mocks.scopeState.key = 'scope:second';
      });
    });

    expect(container.textContent).toBe('');
    expect(onClose).toHaveBeenCalledOnce();
  });
});

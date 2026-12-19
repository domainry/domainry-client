import { beforeEach, describe, expect, it } from 'vitest';
import { resolveMessageLocateReadiness } from './resolveMessageLocateReadiness';
import type { FeedLocateRequest } from './types';

function createScroller() {
  const scroller = document.createElement('div');
  scroller.id = 'chat-root-scroller';
  scroller.getBoundingClientRect = () =>
    ({ top: 0, bottom: 100, width: 100, height: 100 }) as DOMRect;
  document.body.appendChild(scroller);
  return scroller;
}

function request(input?: Partial<FeedLocateRequest>): FeedLocateRequest {
  return {
    kind: 'turn',
    key: 1,
    index: 3,
    messageId: 101,
    ...input,
  };
}

describe('resolveMessageLocateReadiness', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('waits until the virtual window covers the target index', () => {
    createScroller();

    expect(
      resolveMessageLocateReadiness({
        scrollerId: 'chat-root-scroller',
        request: request(),
        windowStart: 0,
        windowEnd: 2,
      }),
    ).toEqual({ kind: 'waiting-window' });
  });

  it('waits until the target message DOM is rendered', () => {
    createScroller();

    expect(
      resolveMessageLocateReadiness({
        scrollerId: 'chat-root-scroller',
        request: request(),
        windowStart: 0,
        windowEnd: 10,
      }),
    ).toEqual({ kind: 'waiting-target' });
  });

  it('is ready when the target turn DOM is rendered', () => {
    const scroller = createScroller();
    const turn = document.createElement('div');
    turn.setAttribute('data-turn-key', 'turn-3');
    turn.getBoundingClientRect = () =>
      ({ top: 20, bottom: 60, width: 100, height: 40 }) as DOMRect;
    scroller.appendChild(turn);

    expect(
      resolveMessageLocateReadiness({
        scrollerId: 'chat-root-scroller',
        request: request({ turnKey: 'turn-3' }),
        windowStart: 0,
        windowEnd: 10,
      }),
    ).toEqual({ kind: 'ready' });
  });

  it('is ready when the target turn DOM is rendered outside the viewport', () => {
    const scroller = createScroller();
    const turn = document.createElement('div');
    turn.setAttribute('data-turn-key', 'turn-3');
    turn.getBoundingClientRect = () =>
      ({ top: -300, bottom: -120, width: 100, height: 180 }) as DOMRect;
    scroller.appendChild(turn);

    expect(
      resolveMessageLocateReadiness({
        scrollerId: 'chat-root-scroller',
        request: request({ turnKey: 'turn-3' }),
        windowStart: 0,
        windowEnd: 10,
      }),
    ).toEqual({ kind: 'ready' });
  });
});

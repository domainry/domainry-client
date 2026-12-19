import type { ChatTurnData } from '@verdent/shared';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useHydratedDiffStatus } from './useHydratedDiffStatus';

describe('useHydratedDiffStatus', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('consumes best-effort hydration failures instead of leaking an unhandled rejection', async () => {
    const getAndUpdateDiffStatus = vi.fn().mockRejectedValue(new Error('diff unavailable'));
    const transport = {
      sessions: { getAndUpdateDiffStatus },
    } as Parameters<typeof useHydratedDiffStatus>[2];
    const turn = createTurn();

    await act(async () => {
      root.render(
        <Harness turn={turn} transport={transport}>
          ready
        </Harness>,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(getAndUpdateDiffStatus).toHaveBeenCalledWith(
      'session-1',
      turn.userMessageId,
      turn.statusMessageId,
    );
    expect(container.textContent).toBe('ready');
  });
});

function Harness({
  children,
  turn,
  transport,
}: {
  children: ReactNode;
  turn: ChatTurnData;
  transport: Parameters<typeof useHydratedDiffStatus>[2];
}) {
  useHydratedDiffStatus(turn, 'session-1', transport);
  return children;
}

function createTurn(): ChatTurnData {
  return {
    userMessageId: 'msg_user_1',
    statusMessageId: 'msg_status_1',
    userCheckpointId: 'ck_user_1',
    statusCheckpointId: 'ck_status_1',
    agentWorkingTree: { messages: [] },
  } as ChatTurnData;
}

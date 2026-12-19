import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getThreadTurnsBatch: vi.fn(),
}));

vi.mock('./IPCService', () => ({
  ipcService: {
    sessions: {
      getThreadTurnsBatch: mocks.getThreadTurnsBatch,
    },
  },
}));

import { getThreadTurnsBatched } from './threadTurnsBatch';

beforeEach(() => {
  mocks.getThreadTurnsBatch.mockReset();
});

it('coalesces thread reads from one render batch by session', async () => {
  mocks.getThreadTurnsBatch.mockResolvedValue([
    { parentMsgId: 11, turns: [] },
    { parentMsgId: 12, turns: [] },
  ]);

  const first = getThreadTurnsBatched('session-1', 11);
  const second = getThreadTurnsBatched('session-1', 12);
  await Promise.resolve();

  expect(mocks.getThreadTurnsBatch).toHaveBeenCalledOnce();
  expect(mocks.getThreadTurnsBatch).toHaveBeenCalledWith('session-1', [11, 12]);
  await expect(Promise.all([first, second])).resolves.toEqual([[], []]);
});

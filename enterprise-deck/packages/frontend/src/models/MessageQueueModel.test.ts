import { describe, expect, it, vi } from 'vitest';
import { MessageQueueModel } from './MessageQueueModel';

describe('MessageQueueModel', () => {
  it('uses the injected session transport for queue reads and writes', async () => {
    const queued = {
      id: 'queue-1',
      message: { content: 'hello' },
      images: [],
      createdAt: 1,
      status: 'pending',
    };
    const messageQueue = {
      get: vi.fn(async () => [queued]),
      add: vi.fn(async () => queued),
    };
    const transport = { messageQueue } as never;
    const model = new MessageQueueModel('session-1', transport);

    await model.load();
    await model.add({ content: 'hello' } as never, []);

    expect(messageQueue.get).toHaveBeenCalledWith('session-1');
    expect(messageQueue.add).toHaveBeenCalledWith(
      'session-1',
      { content: 'hello' },
      [],
      undefined,
    );
    expect(model.messages).toHaveLength(1);
    expect((model as unknown as { transport: unknown }).transport).toBe(transport);
  });
});

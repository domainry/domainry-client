import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ipcService, streamService } from './IPCService';

const invoke = vi.fn(async () => ({ success: true, data: 'ok' }));
const send = vi.fn();

beforeEach(() => {
  invoke.mockClear();
  send.mockClear();
  Object.defineProperty(window, 'verdentIPC', {
    value: {
      invoke,
      postMessage: vi.fn(),
      send,
    },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(window, 'verdentEvent', {
    value: {
      on: vi.fn(),
      removeAllListeners: vi.fn(),
    },
    configurable: true,
    writable: true,
  });
});

describe('IPCService transport proxy', () => {
  it('preserves the IPC channel and arguments for business calls', async () => {
    const result = await ipcService.projects.get(42);

    expect(result).toBe('ok');
    expect(invoke).toHaveBeenCalledOnce();
    expect(invoke).toHaveBeenCalledWith('verdent:projects:get', 42);
  });

  it('does not turn JavaScript introspection into IPC calls', async () => {
    const proxy = ipcService as unknown as Function;
    const namespace = ipcService.projects as unknown as object;

    expect(typeof proxy.name).toBe('string');
    expect(proxy.valueOf()).toBe(proxy);
    expect(() => proxy.toString()).not.toThrow();
    expect(Reflect.get(proxy, Symbol.toStringTag)).toBeUndefined();
    expect(Reflect.get(proxy, 'then')).toBeUndefined();
    expect(Object.prototype.valueOf.call(namespace)).toBe(namespace);
    await expect(Promise.resolve(proxy)).resolves.toBe(proxy);

    expect(invoke).not.toHaveBeenCalled();
  });

  it('preserves the stream channel and arguments', () => {
    const params = {
      msgId: 0,
      sessionId: 'session-id',
      uploadSessionId: 'upload-id',
      checkpointId: '',
      workingDir: '/workspace',
      description: 'description',
      userKey: 'user-key',
      userQuery: 'query',
      attachments: [],
    };

    const stream = streamService.benchmark.generateAndUploadCheckpointDiff(params);

    expect(send).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledWith(
      'verdent:benchmark:generateAndUploadCheckpointDiff',
      expect.stringMatching(/^verdent:benchmark:generateAndUploadCheckpointDiff-/),
      params,
    );

    stream.cancel();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]?.[0]).toMatch(
      /^verdent:benchmark:generateAndUploadCheckpointDiff-.*:cancel$/,
    );
  });
});

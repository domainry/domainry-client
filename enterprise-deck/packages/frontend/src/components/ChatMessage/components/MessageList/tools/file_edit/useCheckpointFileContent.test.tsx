import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type CheckpointFileContentTransport,
  readCheckpointFileContent,
  useCheckpointFileContent,
} from './useCheckpointFileContent';

function createTransport(
  getCheckpointFileContent: CheckpointFileContentTransport['sessions']['getCheckpointFileContent'],
): CheckpointFileContentTransport {
  return {
    sessions: {
      getCheckpointFileContent,
      getTurnCheckpointIds: vi.fn(),
    },
  };
}

function CheckpointProbe({
  transport,
  streamedContent,
}: {
  transport: CheckpointFileContentTransport;
  streamedContent: string;
}) {
  const checkpointContent = useCheckpointFileContent({
    active: true,
    transport,
    scopeKey: 'local:project:1',
    sessionId: 'session-1',
    directCheckpointId: 'checkpoint-1',
    userMessageId: 1,
    statusMessageId: 2,
    filePath: 'src/lib/gomoku.ts',
  });

  return <div data-content={`${checkpointContent ?? ''}:${streamedContent}`} />;
}

describe('checkpoint file content reads', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.clearAllMocks();
  });

  it('does not restart the transport read when streamed content changes', async () => {
    const getCheckpointFileContent = vi.fn().mockResolvedValue('checkpoint content');
    const transport = createTransport(getCheckpointFileContent);

    await act(async () => {
      root.render(<CheckpointProbe transport={transport} streamedContent='first chunk' />);
    });
    await act(async () => {
      root.render(<CheckpointProbe transport={transport} streamedContent='second chunk' />);
    });

    expect(getCheckpointFileContent).toHaveBeenCalledTimes(1);
    expect(container.querySelector('div')?.getAttribute('data-content')).toBe(
      'checkpoint content:second chunk',
    );
  });

  it('deduplicates completed reads for the same immutable checkpoint file', async () => {
    const getCheckpointFileContent = vi.fn().mockResolvedValue('checkpoint content');
    const transport = createTransport(getCheckpointFileContent);

    await expect(
      Promise.all([
        readCheckpointFileContent(
          transport,
          'local:project:1',
          'session-1',
          'checkpoint-1',
          'src/lib/gomoku.ts',
        ),
        readCheckpointFileContent(
          transport,
          'local:project:1',
          'session-1',
          'checkpoint-1',
          'src/lib/gomoku.ts',
        ),
      ]),
    ).resolves.toEqual(['checkpoint content', 'checkpoint content']);
    await expect(
      readCheckpointFileContent(
        transport,
        'local:project:1',
        'session-1',
        'checkpoint-1',
        'src/lib/gomoku.ts',
      ),
    ).resolves.toBe('checkpoint content');

    expect(getCheckpointFileContent).toHaveBeenCalledTimes(1);
  });

  it('deduplicates when the transport returns a new sessions proxy on every access', async () => {
    const getCheckpointFileContent = vi.fn().mockResolvedValue('checkpoint content');
    const getTurnCheckpointIds = vi.fn();
    const transport: CheckpointFileContentTransport = {
      get sessions() {
        return {
          getCheckpointFileContent,
          getTurnCheckpointIds,
        };
      },
    };

    await expect(
      readCheckpointFileContent(
        transport,
        'local:project:1',
        'session-1',
        'checkpoint-1',
        'src/lib/gomoku.ts',
      ),
    ).resolves.toBe('checkpoint content');
    await expect(
      readCheckpointFileContent(
        transport,
        'local:project:1',
        'session-1',
        'checkpoint-1',
        'src/lib/gomoku.ts',
      ),
    ).resolves.toBe('checkpoint content');

    expect(getCheckpointFileContent).toHaveBeenCalledTimes(1);
  });

  it('keeps local and cloud project cache entries isolated', async () => {
    const getCheckpointFileContent = vi
      .fn()
      .mockResolvedValueOnce('local content')
      .mockResolvedValueOnce('cloud content');
    const transport = createTransport(getCheckpointFileContent);

    await expect(
      readCheckpointFileContent(
        transport,
        'local:project:1',
        'session-1',
        'checkpoint-1',
        'src/lib/gomoku.ts',
      ),
    ).resolves.toBe('local content');
    await expect(
      readCheckpointFileContent(
        transport,
        'cloud:project:1',
        'session-1',
        'checkpoint-1',
        'src/lib/gomoku.ts',
      ),
    ).resolves.toBe('cloud content');

    expect(getCheckpointFileContent).toHaveBeenCalledTimes(2);
  });

  it('retries a failed checkpoint read instead of caching the rejection', async () => {
    const getCheckpointFileContent = vi
      .fn()
      .mockRejectedValueOnce(new Error('temporary failure'))
      .mockResolvedValueOnce('checkpoint content');
    const transport = createTransport(getCheckpointFileContent);

    await expect(
      readCheckpointFileContent(
        transport,
        'local:project:1',
        'session-1',
        'checkpoint-1',
        'src/lib/gomoku.ts',
      ),
    ).rejects.toThrow('temporary failure');
    await expect(
      readCheckpointFileContent(
        transport,
        'local:project:1',
        'session-1',
        'checkpoint-1',
        'src/lib/gomoku.ts',
      ),
    ).resolves.toBe('checkpoint content');

    expect(getCheckpointFileContent).toHaveBeenCalledTimes(2);
  });
});

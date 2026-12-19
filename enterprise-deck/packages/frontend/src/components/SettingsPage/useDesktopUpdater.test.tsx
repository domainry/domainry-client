import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  eventHandlers: new Map<string, (...args: unknown[]) => void>(),
  getVersion: vi.fn(),
  getCurrentUpdateState: vi.fn(),
  checkForUpdates: vi.fn(),
  downloadUpdate: vi.fn(),
  installUpdate: vi.fn(),
  cancelDownload: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
}));

vi.mock('@lingui/core/macro', () => ({
  t: (parts: TemplateStringsArray) => parts.join(''),
}));

vi.mock('@/components/Toast', () => ({
  toastController: {
    error: mocks.toastError,
    info: mocks.toastInfo,
  },
}));

vi.mock('../../services/IPCService', () => ({
  ipcService: {
    client: { getVersion: mocks.getVersion },
    updater: {
      getCurrentUpdateState: mocks.getCurrentUpdateState,
      checkForUpdates: mocks.checkForUpdates,
      downloadUpdate: mocks.downloadUpdate,
      installUpdate: mocks.installUpdate,
      cancelDownload: mocks.cancelDownload,
    },
  },
  ipcEvent: {
    on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
      mocks.eventHandlers.set(event, handler);
      return () => mocks.eventHandlers.delete(event);
    }),
  },
}));

import { useDesktopUpdater } from './useDesktopUpdater';

type UpdaterState = ReturnType<typeof useDesktopUpdater>;

function Harness({
  enabled = true,
  onState,
}: {
  enabled?: boolean;
  onState: (state: UpdaterState) => void;
}) {
  onState(useDesktopUpdater(enabled));
  return null;
}

describe('useDesktopUpdater install handoff', () => {
  let container: HTMLDivElement;
  let root: Root;
  let states: UpdaterState[];

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    mocks.eventHandlers.clear();
    mocks.getVersion.mockReset().mockResolvedValue('2.11.0-beta.3');
    mocks.getCurrentUpdateState.mockReset().mockResolvedValue({
      state: 'downloaded',
      downloadProgress: null,
      latestVersion: '2.11.0-beta.5',
    });
    mocks.checkForUpdates.mockReset();
    mocks.downloadUpdate.mockReset();
    mocks.installUpdate.mockReset();
    mocks.cancelDownload.mockReset();
    mocks.toastError.mockReset();
    mocks.toastInfo.mockReset();
    states = [];
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root.render(<Harness onState={state => states.push(state)} />);
      await Promise.resolve();
      await Promise.resolve();
    });
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.useRealTimers();
  });

  it('restores the downloaded state when the user cancels confirmation', async () => {
    mocks.installUpdate.mockResolvedValue('cancelled');

    await act(async () => {
      await states.at(-1)?.installUpdate();
    });

    expect(states.at(-1)?.updateState).toBe('downloaded');
    expect(mocks.toastError).not.toHaveBeenCalled();
  });

  it('waits for the main process to recover a stalled handoff', async () => {
    mocks.installUpdate.mockResolvedValue('started');

    await act(async () => {
      await states.at(-1)?.installUpdate();
    });

    expect(states.at(-1)?.updateState).toBe('installing');

    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });
    expect(states.at(-1)?.updateState).toBe('installing');

    await act(async () => {
      mocks.eventHandlers.get('updater:install-handoff-stalled')?.();
    });

    expect(states.at(-1)?.updateState).toBe('downloaded');
    expect(mocks.toastError).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Update restart did not begin' }),
    );
  });

  it('shows asynchronous updater errors', async () => {
    mocks.installUpdate.mockResolvedValue('started');

    await act(async () => {
      await states.at(-1)?.installUpdate();
    });
    await act(async () => {
      mocks.eventHandlers.get('updater:error')?.({}, { message: 'handoff failed' });
    });

    expect(states.at(-1)?.updateState).toBe('error');
  });

  it('does not initialize the public updater when disabled', async () => {
    mocks.getCurrentUpdateState.mockClear();
    mocks.eventHandlers.clear();

    await act(async () => {
      root.render(<Harness enabled={false} onState={state => states.push(state)} />);
      await Promise.resolve();
    });

    expect(mocks.getCurrentUpdateState).not.toHaveBeenCalled();
    expect(mocks.eventHandlers.size).toBe(0);
  });
});

import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import type { DiffStatusMeta } from '@verdent/shared';
import { act, type MouseEventHandler, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RestoreCheckpointCard } from './RestoreCheckpointCard';

const checkpointTransportMocks = vi.hoisted(() => ({
  getRollbackDiff: vi.fn(),
  getRollbackFileContents: vi.fn(),
}));
const projectTransportMocks = vi.hoisted(() => {
  let returnFreshCheckpointNamespace = false;
  const transport = {};
  Object.defineProperty(transport, 'checkpoints', {
    get: () => {
      if (returnFreshCheckpointNamespace) {
        returnFreshCheckpointNamespace = false;
        return { ...checkpointTransportMocks };
      }
      return checkpointTransportMocks;
    },
  });
  return {
    transport,
    returnFreshCheckpointNamespaceOnce: () => {
      returnFreshCheckpointNamespace = true;
    },
    reset: () => {
      returnFreshCheckpointNamespace = false;
    },
  };
});
const ipcCheckpointMocks = vi.hoisted(() => ({
  getRollbackDiff: vi.fn(),
  getRollbackFileContents: vi.fn(),
}));
const layoutMocks = vi.hoisted(() => ({
  openIncrementalDiffInEditor: vi.fn(),
  openFileEditorTab: vi.fn(),
}));
const buttonMocks = vi.hoisted((): { disabledOnPress?: () => void } => ({}));

vi.mock('@/services/IPCService', () => ({
  ipcService: {
    checkpoints: ipcCheckpointMocks,
  },
}));

vi.mock('../../hooks/useChatMessageContext', () => ({
  useChatMessageContext: () => ({
    project: {
      transport: projectTransportMocks.transport,
    },
    workspace: {
      layout: layoutMocks,
    },
  }),
}));

vi.mock('@verdent/design/v2', () => ({
  Button: ({
    children,
    isDisabled,
    onPress,
  }: {
    children: ReactNode;
    isDisabled?: boolean;
    onPress?: () => void;
  }) => {
    if (isDisabled) buttonMocks.disabledOnPress = onPress;
    return (
      <button type='button' disabled={isDisabled} onClick={onPress}>
        {children}
      </button>
    );
  },
  IconButton: ({
    icon,
    onClick,
    tooltip,
  }: {
    icon: ReactNode;
    onClick?: MouseEventHandler<HTMLButtonElement>;
    tooltip?: ReactNode;
  }) => (
    <button type='button' aria-label={typeof tooltip === 'string' ? tooltip : undefined} onClick={onClick}>
      {icon}
    </button>
  ),
  cn: (...classes: Array<string | undefined>) => classes.filter(Boolean).join(' '),
}));

vi.mock('@verdent/design/icons', () => ({
  OpenFileIcon: () => <span data-testid='open-file-icon' />,
  RollbackLineIcon: () => <span data-testid='rollback-icon' />,
}));

vi.mock('../MessageList/common/SolidExpandableWithHeader', () => ({
  SolidExpandableWithHeader: ({
    children,
    className,
    footer,
    icon,
    label,
  }: {
    children: ReactNode;
    className?: string;
    footer?: ReactNode;
    icon: ReactNode;
    label: ReactNode;
  }) => (
    <div className={className}>
      <div>
        {icon}
        {label}
      </div>
      {children}
      {footer}
    </div>
  ),
}));

vi.mock('../MessageList/tools/file_edit/FlatFileDiffLine', () => ({
  FlatFileDiffLine: ({ displayName }: { displayName: string }) => <span>{displayName}</span>,
}));

function deferred<T>() {
  let resolve: (value: T | PromiseLike<T>) => void = () => undefined;
  let reject: (reason?: unknown) => void = () => undefined;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

describe('RestoreCheckpointCard', () => {
  let container: HTMLDivElement;
  let root: Root;
  let onConfirm: ReturnType<typeof vi.fn>;
  let onCancel: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    onConfirm = vi.fn();
    onCancel = vi.fn();
    checkpointTransportMocks.getRollbackDiff.mockReset();
    checkpointTransportMocks.getRollbackFileContents.mockReset();
    projectTransportMocks.reset();
    ipcCheckpointMocks.getRollbackDiff.mockReset();
    ipcCheckpointMocks.getRollbackFileContents.mockReset();
    layoutMocks.openIncrementalDiffInEditor.mockReset();
    layoutMocks.openFileEditorTab.mockReset();
    buttonMocks.disabledOnPress = undefined;
    i18n.activate('en');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  const renderCard = async ({
    sessionId = 'session-1',
    checkpointId = 'checkpoint-1',
    hideDiffFiles = false,
  }: {
    sessionId?: string;
    checkpointId?: string | null;
    hideDiffFiles?: boolean;
  } = {}) => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <RestoreCheckpointCard
            sessionId={sessionId}
            checkpointId={checkpointId}
            hideDiffFiles={hideDiffFiles}
            onConfirm={onConfirm}
            onCancel={onCancel}
          />
        </I18nProvider>,
      );
    });
  };

  const getButton = (label: string) => {
    const button = Array.from(container.querySelectorAll('button')).find(
      candidate => candidate.textContent?.trim() === label,
    );
    if (!button) throw new Error(`Button not found: ${label}`);
    return button;
  };

  it('disables confirm while rollback diff is loading', async () => {
    const pending = deferred<DiffStatusMeta | null>();
    checkpointTransportMocks.getRollbackDiff.mockReturnValue(pending.promise);

    await renderCard();

    const loadingStatus = container.querySelector('[role="status"]');
    expect(loadingStatus?.textContent).toBe('Loading…');
    expect(loadingStatus?.children).toHaveLength(0);
    expect(container.querySelector('[data-testid="rollback-diff-body"]')).toBeNull();
    expect(getButton('Confirm').disabled).toBe(true);
    expect(getButton('Cancel').disabled).toBe(false);
    expect(buttonMocks.disabledOnPress).toBeTypeOf('function');

    act(() => {
      buttonMocks.disabledOnPress?.();
    });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('enables confirm after a non-empty rollback diff loads', async () => {
    checkpointTransportMocks.getRollbackDiff.mockResolvedValue({
      files: [{ path: 'src/app.ts', status: 'M', additions: 2, deletions: 1 }],
      fileChangesCount: 1,
    } satisfies DiffStatusMeta);

    await renderCard();

    expect(container.textContent).toContain('src/app.ts');
    expect(container.textContent).toContain('1 file will be modified');
    expect(getButton('Confirm').disabled).toBe(false);
    expect(checkpointTransportMocks.getRollbackDiff).toHaveBeenCalledWith(
      'session-1',
      'checkpoint-1',
    );
    expect(ipcCheckpointMocks.getRollbackDiff).not.toHaveBeenCalled();

    getButton('Confirm').click();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('enables confirm after an empty rollback diff loads', async () => {
    checkpointTransportMocks.getRollbackDiff.mockResolvedValue({
      files: [],
      fileChangesCount: 0,
    } satisfies DiffStatusMeta);

    await renderCard();

    expect(container.textContent).not.toContain('Failed to load diff');
    expect(getButton('Confirm').disabled).toBe(false);
  });

  it('loads the rollback diff once when the checkpoint namespace identity changes', async () => {
    projectTransportMocks.returnFreshCheckpointNamespaceOnce();
    checkpointTransportMocks.getRollbackDiff.mockResolvedValue({
      files: [],
      fileChangesCount: 0,
    } satisfies DiffStatusMeta);

    await renderCard();

    expect(checkpointTransportMocks.getRollbackDiff).toHaveBeenCalledTimes(1);
    expect(container.textContent).not.toContain('Loading…');
    expect(container.textContent).not.toContain('Failed to load diff');
  });

  it('keeps confirm disabled when rollback diff rejects', async () => {
    checkpointTransportMocks.getRollbackDiff.mockRejectedValue(new Error('diff failed'));

    await renderCard();

    expect(container.textContent).toContain('Failed to load diff');
    expect(getButton('Confirm').disabled).toBe(true);
    expect(buttonMocks.disabledOnPress).toBeTypeOf('function');
    act(() => {
      buttonMocks.disabledOnPress?.();
    });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('explains when uncaptured workspace changes make a checkpoint unsafe to restore', async () => {
    checkpointTransportMocks.getRollbackDiff.mockRejectedValue(
      new Error('Workspace snapshot interval contains uncaptured mutation'),
    );

    await renderCard();

    expect(container.textContent).toContain(
      'Some workspace changes were not captured, so this checkpoint cannot be safely restored.',
    );
    expect(getButton('Confirm').disabled).toBe(true);
  });

  it('keeps confirm disabled when rollback diff returns null', async () => {
    checkpointTransportMocks.getRollbackDiff.mockResolvedValue(null);

    await renderCard();

    expect(container.textContent).toContain('Failed to load diff');
    expect(getButton('Confirm').disabled).toBe(true);
  });

  it('skips diff loading and keeps confirm enabled when files are hidden', async () => {
    await renderCard({ hideDiffFiles: true, checkpointId: null });

    expect(checkpointTransportMocks.getRollbackDiff).not.toHaveBeenCalled();
    expect(ipcCheckpointMocks.getRollbackDiff).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain('Loading…');
    expect(container.textContent).not.toContain('Failed to load diff');
    expect(getButton('Confirm').disabled).toBe(false);
  });

  it('ignores a stale diff response after the checkpoint changes', async () => {
    const first = deferred<DiffStatusMeta | null>();
    const second = deferred<DiffStatusMeta | null>();
    checkpointTransportMocks.getRollbackDiff.mockImplementation(
      (_sessionId: string, checkpointId: string) =>
        checkpointId === 'checkpoint-1' ? first.promise : second.promise,
    );

    await renderCard({ checkpointId: 'checkpoint-1' });
    await renderCard({ checkpointId: 'checkpoint-2' });

    await act(async () => {
      second.resolve({
        files: [{ path: 'new.ts', status: 'M', additions: 1, deletions: 0 }],
        fileChangesCount: 1,
      });
      await second.promise;
    });

    expect(container.textContent).toContain('new.ts');
    expect(container.textContent).not.toContain('old.ts');

    await act(async () => {
      first.resolve({
        files: [{ path: 'old.ts', status: 'M', additions: 0, deletions: 1 }],
        fileChangesCount: 1,
      });
      await first.promise;
    });

    expect(container.textContent).toContain('new.ts');
    expect(container.textContent).not.toContain('old.ts');
    expect(getButton('Confirm').disabled).toBe(false);
  });

  it('loads rollback file contents through the project transport', async () => {
    checkpointTransportMocks.getRollbackDiff.mockResolvedValue({
      files: [{ path: 'src/app.ts', status: 'M', additions: 2, deletions: 1 }],
      fileChangesCount: 1,
    } satisfies DiffStatusMeta);
    checkpointTransportMocks.getRollbackFileContents.mockResolvedValue([
      {
        path: 'src/app.ts',
        before: 'const value = 1;',
        after: 'const value = 2;',
      },
    ]);

    await renderCard();

    const fileLabel = Array.from(container.querySelectorAll('span')).find(
      candidate => candidate.textContent === 'src/app.ts',
    );
    if (!fileLabel?.parentElement) throw new Error('Diff file row not found');

    await act(async () => {
      fileLabel.parentElement?.click();
    });

    expect(checkpointTransportMocks.getRollbackFileContents).toHaveBeenCalledWith(
      'session-1',
      'checkpoint-1',
      ['src/app.ts'],
    );
    expect(ipcCheckpointMocks.getRollbackFileContents).not.toHaveBeenCalled();
    expect(layoutMocks.openIncrementalDiffInEditor).toHaveBeenCalledWith(
      {
        filePath: 'src/app.ts',
        original: 'const value = 2;',
        modified: 'const value = 1;',
        label: 'app.ts (Checkpoint ↔ Working Tree)',
        uniqueId: 'rollback:checkpoint-1:src/app.ts',
      },
      { fileTreeVisible: false },
    );
  });
});

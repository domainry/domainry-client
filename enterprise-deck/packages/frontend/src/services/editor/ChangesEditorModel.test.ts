import { describe, expect, it, vi } from 'vitest';
import { ChangesEditorModel } from './ChangesEditorModel';

const mocks = vi.hoisted(() => ({
  localIpcSessions: {
    getCheckpointDiffFileList: vi.fn(async () => {
      throw new Error('local sessions transport should not be used');
    }),
    getCheckpointDiffContents: vi.fn(async () => {
      throw new Error('local sessions transport should not be used');
    }),
    getSessionFullDiff: vi.fn(async () => {
      throw new Error('local sessions transport should not be used');
    }),
  },
  localIpcGit: {
    getCommitFileList: vi.fn(async () => {
      throw new Error('local git transport should not be used');
    }),
    getCommitFileDiffBatch: vi.fn(async () => {
      throw new Error('local git transport should not be used');
    }),
    getCommitFileDiff: vi.fn(async () => {
      throw new Error('local git transport should not be used');
    }),
  },
}));

vi.mock('../IPCService', () => ({
  ipcService: {
    sessions: mocks.localIpcSessions,
    git: mocks.localIpcGit,
  },
}));

vi.mock('../transportDebug', () => ({
  logTransportTrace: vi.fn(),
}));

describe('ChangesEditorModel transport', () => {
  it('uses injected sessions transport for step changes file lists', async () => {
    const cloudSessions = {
      getCheckpointDiffFileList: vi.fn(async () => ['src/App.tsx']),
    };
    const model = new ChangesEditorModel(
      'cloud-session',
      'from-checkpoint',
      'to-checkpoint',
      undefined,
      48,
      '/workspace/virtual-classroom',
      {
        sessions: cloudSessions,
        git: mocks.localIpcGit,
      },
    );

    await model.load();

    expect(cloudSessions.getCheckpointDiffFileList).toHaveBeenCalledWith(
      'cloud-session',
      'from-checkpoint',
      'to-checkpoint',
    );
    expect(mocks.localIpcSessions.getCheckpointDiffFileList).not.toHaveBeenCalled();
    expect(model.diffEntries.map(entry => entry.path)).toEqual(['src/App.tsx']);
  });

  it('uses injected git transport for commit diff list and preload', async () => {
    const cloudGit = {
      getCommitFileList: vi.fn(async () => [
        {
          path: 'src/App.tsx',
          language: 'typescript',
          additions: 2,
          deletions: 1,
          isBinary: false,
        },
      ]),
      getCommitFileDiffBatch: vi.fn(async () => [
        {
          path: 'src/App.tsx',
          original: 'before',
          modified: 'after',
          language: 'typescript',
          isBinary: false,
        },
      ]),
    };
    const model = new ChangesEditorModel(
      undefined,
      undefined,
      undefined,
      'abcdef123456',
      48,
      '/workspace/virtual-classroom',
      {
        sessions: mocks.localIpcSessions,
        git: cloudGit,
      },
    );

    await model.load();
    await vi.waitFor(() => {
      expect(model.preloadComplete).toBe(true);
    });

    expect(cloudGit.getCommitFileList).toHaveBeenCalledWith(
      48,
      '/workspace/virtual-classroom',
      'abcdef123456',
    );
    expect(cloudGit.getCommitFileDiffBatch).toHaveBeenCalledWith(
      48,
      '/workspace/virtual-classroom',
      'abcdef123456',
      [{ path: 'src/App.tsx', originalPath: undefined, submoduleStatus: undefined }],
      5,
    );
    expect(mocks.localIpcGit.getCommitFileList).not.toHaveBeenCalled();
    expect(mocks.localIpcGit.getCommitFileDiffBatch).not.toHaveBeenCalled();
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TextFileDropController } from './TextFileDropController';

const mocks = vi.hoisted(() => ({
  getPathForFile: vi.fn(),
  saveBase64ToTemp: vi.fn(),
  isWebMode: vi.fn(),
  uploadAttachment: vi.fn(),
}));

vi.mock('../../services/BridgeService', () => ({
  bridgeService: {
    getPathForFile: mocks.getPathForFile,
  },
}));

vi.mock('../../services/IPCService', () => ({
  ipcService: {
    file: {
      saveBase64ToTemp: mocks.saveBase64ToTemp,
    },
  },
}));

vi.mock('../../services/ServiceBridge', () => ({
  isWebMode: mocks.isWebMode,
}));

vi.mock('../../services/attachments/AttachmentUploadService', () => ({
  AttachmentUploadError: class AttachmentUploadError extends Error {},
  uploadAttachment: mocks.uploadAttachment,
}));

vi.mock('@/components/Toast', () => ({
  toastController: {
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

function createEditor() {
  const chain = {
    focus: vi.fn(() => chain),
    insertContent: vi.fn(() => chain),
    run: vi.fn(),
  };
  // Minimal stubs of the prosemirror APIs the controller touches when it
  // tries to rewrite placeholder mentions on upload completion. The unit
  // tests below short-circuit before that code path runs (they don't await
  // the upload), so a no-op shape is sufficient.
  return {
    getJSON: vi.fn(() => ({ type: 'doc', content: [] })),
    chain: vi.fn(() => chain),
    state: {
      doc: { descendants: vi.fn() },
      tr: { setNodeMarkup: vi.fn(), delete: vi.fn() },
    },
    view: { dispatch: vi.fn() },
    chainInsertContent: chain.insertContent,
  };
}

describe('TextFileDropController', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.uploadAttachment.mockImplementation(
      () => new Promise(() => {}), // never resolves; tests assert synchronous placeholder insertion
    );
  });

  it('keeps desktop mentions backed by native file paths (no upload)', async () => {
    mocks.isWebMode.mockReturnValue(false);
    mocks.getPathForFile.mockReturnValue('/Users/demo/local.txt');
    const editor = createEditor();
    const file = new File(['hello'], 'local.txt', { type: 'text/plain' });

    await new TextFileDropController().handleFilesSelected([file], editor as never);

    expect(mocks.saveBase64ToTemp).not.toHaveBeenCalled();
    expect(mocks.uploadAttachment).not.toHaveBeenCalled();
    expect(editor.chainInsertContent).toHaveBeenCalledWith([
      {
        type: 'mention',
        attrs: {
          text: '/Users/demo/local.txt',
          title: 'local.txt',
          uploadId: undefined,
        },
      },
      { type: 'text', text: ' ' },
    ]);
  });

});

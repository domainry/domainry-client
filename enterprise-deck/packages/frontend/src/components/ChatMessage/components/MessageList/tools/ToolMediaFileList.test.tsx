import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  openFile: vi.fn(async () => undefined),
  openFileEditorTab: vi.fn(async () => undefined),
  openUrlPreview: vi.fn(),
  saveBase64ToTemp: vi.fn(async () => '/tmp/tool-media-1.png'),
  showErrorToast: vi.fn(),
}));

vi.mock('@lingui/react', () => ({ useLingui: () => ({}) }));
vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce(
      (result, part, index) =>
        result + part + (index < values.length ? String(values[index]) : ''),
      '',
    ),
}));
vi.mock('@/components/AppViewModel', () => ({
  appViewModel: { showErrorToast: mocks.showErrorToast },
}));
vi.mock('@verdent/design/icons', () => ({
  ImageIcon: () => <span data-testid='image-icon' />,
  VideoIcon: () => <span data-testid='video-icon' />,
}));
vi.mock('@/components/FileIcon', () => ({
  FileIcon: ({ path }: { path: string }) => <span data-testid='file-icon'>{path}</span>,
}));
vi.mock('@/components/LeftEllipsis', () => ({
  LeftEllipsis: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));
vi.mock('@/components/MobileHtmlPreview/openUrlInPreview', () => ({
  openUrlInPreview: vi.fn(),
}));
vi.mock('@/services/IPCService', () => ({
  ipcService: { file: { saveBase64ToTemp: mocks.saveBase64ToTemp } },
}));
vi.mock('../../../hooks/useChatMessageContext', () => ({
  useChatMessageContext: () => ({
    openUrlPreview: mocks.openUrlPreview,
    project: { id: 7, sourceKind: 'local' },
    workspace: { layout: { openFileEditorTab: mocks.openFileEditorTab } },
  }),
}));
vi.mock('../hooks/useOpenToolFile', () => ({
  useOpenToolFile: (path?: string) => ({
    canOpenFile: Boolean(path),
    openFile: mocks.openFile,
  }),
}));

import { ToolMediaFileList } from './ToolMediaFileList';

describe('ToolMediaFileList', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    mocks.openFile.mockClear();
    mocks.openFileEditorTab.mockClear();
    mocks.openUrlPreview.mockClear();
    mocks.saveBase64ToTemp.mockClear();
    mocks.showErrorToast.mockClear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('renders image and video results as file rows without inline media', async () => {
    await act(async () => {
      root.render(
        <ToolMediaFileList
          files={[
            { base64: 'image-data', fileName: 'search-result.png', mimeType: 'image/png' },
            { path: '/project/demo.mp4', mimeType: 'video/mp4' },
          ]}
        />,
      );
    });

    expect(container.textContent).toContain('search-result.png');
    expect(container.textContent).toContain('demo.mp4');
    expect(container.querySelectorAll('[data-testid="image-icon"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-testid="video-icon"]')).toHaveLength(1);
    expect(container.querySelector('[data-testid="file-icon"]')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('video')).toBeNull();
  });

  it('persists an embedded result once and opens it in the right file preview', async () => {
    await act(async () => {
      root.render(
        <ToolMediaFileList
          files={[
            { base64: 'image-data', fileName: 'search-result.png', mimeType: 'image/png' },
          ]}
        />,
      );
    });

    const fileButton = container.querySelector('button');
    await act(async () => {
      fileButton?.click();
    });
    await act(async () => {
      fileButton?.click();
    });

    expect(mocks.saveBase64ToTemp).toHaveBeenCalledOnce();
    expect(mocks.saveBase64ToTemp).toHaveBeenCalledWith(
      'image-data',
      'search-result.png',
      7,
    );
    expect(mocks.openFileEditorTab).toHaveBeenCalledTimes(2);
    expect(mocks.openFileEditorTab).toHaveBeenLastCalledWith(
      '/tmp/tool-media-1.png',
      undefined,
      undefined,
      { fileTreeVisible: false },
    );
  });
});

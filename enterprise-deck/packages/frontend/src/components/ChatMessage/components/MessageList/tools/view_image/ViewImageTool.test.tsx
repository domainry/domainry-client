import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import ViewImageTool from './ViewImageTool';

vi.mock('../ToolMediaFileList', () => ({
  ToolMediaFileList: ({ files }: { files: Array<{ path?: string; fileName?: string }> }) => (
    <div data-testid='media-files'>
      {files.map(file => (
        <span key={file.path ?? file.fileName}>{file.path ?? file.fileName}</span>
      ))}
    </div>
  ),
}));

describe('ViewImageTool', () => {
  let container: HTMLDivElement | undefined;

  afterEach(() => {
    container?.remove();
    container = undefined;
  });

  it('shows a viewed image as one file row without a duplicate status row', async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const tool = {
      id: 'image',
      type: 'toolCall',
      toolName: 'view_image',
      toolInput: { path: '/tmp/preview.png' },
      toolStatus: 'success',
      toolResultImages: [
        { mimeType: 'image/png', data: 'safe-data' },
        { mimeType: 'image/svg+xml', data: 'unsafe-data' },
      ],
    } as AgentWorkingTreeToolCallMessage;

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ViewImageTool tool={tool} />
        </I18nProvider>,
      );
    });

    expect(container.textContent).not.toContain('Viewed image');
    expect(container.querySelector('[data-testid="media-files"]')?.textContent).toBe(
      '/tmp/preview.png',
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('video')).toBeNull();

    await act(async () => root.unmount());
  });
});

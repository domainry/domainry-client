import { describe, expect, it } from 'vitest';
import { resolveWorkspacePathReference } from '../../utils/filePath';
import {
  extractOpenInBrowserPreview,
  type ProjectPreviewCandidate,
  resolveLatestProjectPreview,
  resolveProjectPreviewCandidate,
} from './projectPreviewTarget';

describe('resolveProjectPreviewCandidate', () => {
  const workspacePath = '/workspace/projects/site';

  const createUrlCandidate = (url: string) => ({
    kind: 'url',
    target: {
      url,
      previewToolName: 'web_open_in_browser',
      projectSource: 'cloud',
    },
  }) satisfies ProjectPreviewCandidate;

  const resolveFileCandidate = (filePath: string) =>
    resolveProjectPreviewCandidate(
      {
        kind: 'file',
        filePath,
      } satisfies ProjectPreviewCandidate,
      workspacePath,
    );

  it('resolves rooted and relative project paths from the workspace', () => {
    expect(resolveFileCandidate('/pages/index.html')?.url).toBe(
      'file:///workspace/projects/site/pages/index.html',
    );
    expect(resolveFileCandidate('pages/index.html')?.url).toBe(
      'file:///workspace/projects/site/pages/index.html',
    );
  });

  it('preserves a path that is already scoped to the workspace', () => {
    expect(resolveFileCandidate('/workspace/projects/site/pages/index.html')?.url).toBe(
      'file:///workspace/projects/site/pages/index.html',
    );
  });

  it('does not allow a relative path to escape its workspace', () => {
    expect(resolveFileCandidate('../index.html')).toBeNull();
  });

  it('keeps file tool results inside the workspace and rejects outside paths', () => {
    expect(
      resolveProjectPreviewCandidate(
        createUrlCandidate('file:///workspace/projects/site/index.html'),
        workspacePath,
      )?.url,
    ).toBe('file:///workspace/projects/site/index.html');
    expect(
      resolveProjectPreviewCandidate(
        createUrlCandidate('file:///home/verdent/.env'),
        workspacePath,
      ),
    ).toBeNull();
  });

  it('selects the latest preview by production time', () => {
    expect(
      resolveLatestProjectPreview([
        {
          candidate: createUrlCandidate('https://older.example/'),
          producedAt: 100,
          workspacePath,
        },
        {
          candidate: createUrlCandidate('https://latest.example/'),
          producedAt: 200,
          workspacePath,
        },
      ])?.url,
    ).toBe('https://latest.example/');
  });

  it('uses Windows path semantics for drive casing and rooted references', () => {
    const windowsWorkspace = 'C:\\Workspace\\Site';

    expect(
      resolveWorkspacePathReference(
        windowsWorkspace,
        'c:\\workspace\\site\\pages\\index.html',
      ),
    ).toBe('C:/workspace/site/pages/index.html');
    expect(resolveWorkspacePathReference(windowsWorkspace, '\\pages\\index.html')).toBe(
      'C:\\Workspace\\Site\\pages\\index.html',
    );
  });

  it('takes project source from the session instead of the preview tool name', () => {
    const messages = [
      {
        type: 'toolCall',
        toolName: 'open_in_browser',
        toolStatus: 'success',
        toolInput: { url: 'https://preview.example/' },
      },
    ];

    expect(extractOpenInBrowserPreview(messages, 'cloud')).toEqual(
      expect.objectContaining({
        previewToolName: 'open_in_browser',
        projectSource: 'cloud',
      }),
    );
  });
});

import type { WorkspaceModel } from '@/models/WorkspaceModel';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  collectSessionArtifacts,
  getArtifactFileExt,
  getArtifactFileName,
  createArtifactFileUrl,
  isAbsoluteArtifactPath,
  isArtifactExt,
  resolveArtifactFilePath,
  resolveArtifactSourceWorkspace,
  resolveRelativeArtifactPath,
} from './artifactUtils';

const appControllerMock = vi.hoisted(() => ({
  projects: [] as Array<{
    findSessionById: (sessionId: string) => unknown;
    findWorkspaceBySessionId?: (sessionId: string) => { path: string } | undefined;
    path?: string;
    workspaces?: Array<{ path: string }>;
  }>,
  managerProject: undefined as
    | {
        findSessionById: (sessionId: string) => unknown;
        findWorkspaceBySessionId?: (sessionId: string) => { path: string } | undefined;
        path?: string;
      }
    | undefined,
}));

vi.mock('@/models/AppController', () => ({
  appController: appControllerMock,
}));

describe('artifactUtils', () => {
  beforeEach(() => {
    appControllerMock.projects = [];
    appControllerMock.projects = [];
    appControllerMock.managerProject = undefined;
  });

  it('keeps parser support for non-displayed artifact extensions', () => {
    expect(isArtifactExt('/tmp/out/data.json')).toBe(true);
    expect(isArtifactExt('/tmp/out/vector.svg')).toBe(true);
    expect(isArtifactExt('/tmp/out/movie.mov')).toBe(true);
  });

  it('extracts artifact extensions and names across POSIX and Windows-style paths', () => {
    expect(getArtifactFileExt('/tmp/report.PDF')).toBe('pdf');
    expect(getArtifactFileExt('C:\\Users\\me\\site.HTML')).toBe('html');
    expect(getArtifactFileExt('\\\\server\\share\\archive.tgz')).toBe('tgz');
    expect(getArtifactFileName('C:\\Users\\me\\site.HTML')).toBe('site.HTML');
    expect(getArtifactFileName('\\\\server\\share\\archive.tgz')).toBe('archive.tgz');
  });

  it('recognizes absolute artifact paths across supported path syntaxes', () => {
    expect(isAbsoluteArtifactPath('/tmp/report.pdf')).toBe(true);
    expect(isAbsoluteArtifactPath('~/report.pdf')).toBe(true);
    expect(isAbsoluteArtifactPath('C:\\Users\\me\\report.pdf')).toBe(true);
    expect(isAbsoluteArtifactPath('D:/data/report.pdf')).toBe(true);
    expect(isAbsoluteArtifactPath('\\\\server\\share\\report.pdf')).toBe(true);
    expect(isAbsoluteArtifactPath('./report.pdf')).toBe(false);
    expect(isAbsoluteArtifactPath('../report.pdf')).toBe(false);
    expect(isAbsoluteArtifactPath('out/report.pdf')).toBe(false);
  });

  it('does not prepend a workspace to absolute or home-relative artifact paths', () => {
    expect(resolveRelativeArtifactPath('/workspace/project', '/tmp/report.pdf')).toBe('/tmp/report.pdf');
    expect(resolveRelativeArtifactPath('/workspace/project', '~/report.pdf')).toBe('~/report.pdf');
    expect(resolveRelativeArtifactPath('/workspace/project', 'C:\\Users\\me\\report.pdf')).toBe(
      'C:\\Users\\me\\report.pdf',
    );
    expect(resolveRelativeArtifactPath('/workspace/project', 'out/report.pdf')).toBe(
      '/workspace/project/out/report.pdf',
    );
    expect(resolveRelativeArtifactPath('/workspace/project', './out/report.pdf')).toBe(
      '/workspace/project/out/report.pdf',
    );
    expect(resolveRelativeArtifactPath('C:\\workspace\\project', '.\\out\\report.pdf')).toBe(
      'C:\\workspace\\project/out\\report.pdf',
    );
  });

  it('creates platform-compatible file URLs', () => {
    expect(createArtifactFileUrl('/tmp/site.html')).toBe('file:///tmp/site.html');
    expect(createArtifactFileUrl('C:\\Users\\me\\site.html')).toBe('file:///C:/Users/me/site.html');
    expect(createArtifactFileUrl('\\\\server\\share\\site.html')).toBe('file://server/share/site.html');
    expect(createArtifactFileUrl('/tmp/my site.html')).toBe('file:///tmp/my%20site.html');
    expect(createArtifactFileUrl('/tmp/a#b.html')).toBe('file:///tmp/a%23b.html');
    expect(createArtifactFileUrl('/tmp/a?b.html')).toBe('file:///tmp/a%3Fb.html');
    expect(createArtifactFileUrl('/tmp/a%23b.html')).toBe('file:///tmp/a%2523b.html');
  });

  it('uses the same path classification in resolveArtifactFilePath', () => {
    expect(
      resolveArtifactFilePath({
        filePath: 'C:\\Users\\me\\report.pdf',
        projectName: '',
        taskName: '',
        taskSessionId: 'missing-session',
        modifiedAt: 0,
        messageId: 'm1',
      }),
    ).toBe('C:\\Users\\me\\report.pdf');
  });

  it('collects artifacts from Windows producer commands', () => {
    const session = {
      id: 'windows-session',
      chatTurns: [
        {
          userMessage: { content: 'generate report' },
          userMessageTimestamp: 100,
          agentWorkingTree: {
            messages: [
              {
                id: 'tool-win',
                type: 'toolCall',
                toolName: 'bash',
                toolInput: { command: 'python make_report.py C:\\Users\\me\\Documents\\out\\report.pdf' },
              },
            ],
          },
        },
      ],
    };

    expect(collectSessionArtifacts(session as never, 'win-project').map(item => item.filePath)).toEqual([
      'C:\\Users\\me\\Documents\\out\\report.pdf',
    ]);
  });

  it('does not collect artifacts from bash output text', () => {
    const session = {
      id: 'image-session',
      chatTurns: [
        {
          userMessage: { content: '生成3个图片' },
          userMessageTimestamp: 100,
          agentWorkingTree: {
            messages: [
              {
                id: 'tool-1',
                type: 'toolCall',
                toolName: 'bash',
                toolInput: { command: 'python generate_images.py' },
                toolResult:
                  '📊 图片 1:\n   文件: /Users/me/Documents/verdent-projects/111-task/random_image_1.png\n📊 图片 2:\n   文件: /Users/me/Documents/verdent-projects/111-task/random_image_2.png',
              },
            ],
          },
        },
      ],
    };

    expect(collectSessionArtifacts(session as never, '111-task').map(item => item.filePath)).toEqual([]);
  });

  it('collects artifacts from visible assistant text', () => {
    const session = {
      id: 'text-session',
      chatTurns: [
        {
          userMessage: { content: '生成随机图片' },
          userMessageTimestamp: 100,
          agentWorkingTree: {
            messages: [
              {
                id: 'text-1',
                type: 'view',
                textType: 'text',
                text: '第一张图片的绝对路径是 /Users/me/.verdent/verdent-projects/new_project/web-snake/random_img_1.png，第二张图片的绝对路径是 /Users/me/.verdent/verdent-projects/new_project/web-snake/random_img_2.png。',
              },
            ],
          },
        },
      ],
    };

    expect(collectSessionArtifacts(session as never, 'web-snake').map(item => item.filePath)).toEqual([
      '/Users/me/.verdent/verdent-projects/new_project/web-snake/random_img_1.png',
      '/Users/me/.verdent/verdent-projects/new_project/web-snake/random_img_2.png',
    ]);
  });

  it('collects artifacts from visible assistant markdown links', () => {
    const session = {
      id: 'markdown-link-session',
      chatTurns: [
        {
          userMessage: { content: '生成报告和图片' },
          userMessageTimestamp: 100,
          agentWorkingTree: {
            messages: [
              {
                id: 'text-link-1',
                type: 'view',
                textType: 'text',
                text: [
                  '报告：[Report](/Users/me/project/out/report.pdf)',
                  '图片：![Chart](/Users/me/project/out/chart.png)',
                ].join('\n'),
              },
            ],
          },
        },
      ],
    };

    expect(collectSessionArtifacts(session as never, 'web-snake').map(item => item.filePath)).toEqual([
      '/Users/me/project/out/report.pdf',
      '/Users/me/project/out/chart.png',
    ]);
  });

  it('does not collect browser preview URLs as persisted artifacts', () => {
    const session = {
      id: 'browser-preview-session',
      chatTurns: [
        {
          userMessage: { content: 'open previews' },
          userMessageTimestamp: 100,
          agentWorkingTree: {
            messages: [
              {
                id: 'open-desktop',
                type: 'toolCall',
                toolName: 'open_in_browser',
                toolStatus: 'success',
                toolInput: { url: 'https://example.com/demo', title: 'Demo Site' },
              },
              {
                id: 'open-web',
                type: 'toolCall',
                toolName: 'web_open_in_browser',
                toolStatus: 'success',
                toolInput: { url: 'https://preview.example.com/app', title: 'Cloud App' },
              },
            ],
          },
        },
      ],
    };

    expect(collectSessionArtifacts(session as never, 'preview-project')).toEqual([]);
  });

  it('resolves artifacts from workspace-backed manager sessions', () => {
    appControllerMock.managerProject = {
      findSessionById: sessionId => (sessionId === 'manager-session' ? { id: sessionId } : undefined),
      findWorkspaceBySessionId: sessionId =>
        sessionId === 'manager-session'
          ? { path: '/Users/me/.verdent/workspace/749268748912459776' }
          : undefined,
      path: '/Users/me/.verdent/workspace/749268748912459776',
    };

    expect(
      resolveArtifactFilePath({
        filePath: 'new-project/ddd.html',
        projectName: '',
        taskName: '',
        taskSessionId: 'manager-session',
        modifiedAt: 0,
        messageId: 'm1',
      }),
    ).toBe('/Users/me/.verdent/workspace/749268748912459776/new-project/ddd.html');

    expect(
      resolveArtifactFilePath({
        filePath: 'ddd.html',
        projectName: '',
        taskName: '',
        taskSessionId: 'manager-session',
        modifiedAt: 0,
        messageId: 'm2',
      }),
    ).toBe('/Users/me/.verdent/workspace/749268748912459776/new-project/ddd.html');

    expect(
      resolveArtifactFilePath({
        filePath: '/Users/me/.verdent/workspace/749268748912459776/random.pdf',
        projectName: '',
        taskName: '',
        taskSessionId: 'manager-session',
        modifiedAt: 0,
        messageId: 'm3',
      }),
    ).toBe('/Users/me/.verdent/workspace/749268748912459776/random.pdf');

    expect(
      resolveArtifactFilePath({
        filePath: 'new-project\\win.html',
        projectName: '',
        taskName: '',
        taskSessionId: 'manager-session',
        modifiedAt: 0,
        messageId: 'm4',
      }),
    ).toBe('/Users/me/.verdent/workspace/749268748912459776/new-project/win.html');

    expect(
      resolveArtifactFilePath({
        filePath: 'manager-session/report.md',
        projectName: '',
        taskName: '',
        taskSessionId: 'manager-session',
        modifiedAt: 0,
        messageId: 'm5',
      }),
    ).toBe('/Users/me/.verdent/workspace/749268748912459776/manager-session/report.md');

    expect(
      resolveArtifactFilePath({
        filePath: 'memories/semantic/entities/projects/debounce/index.md',
        projectName: '',
        taskName: '',
        taskSessionId: 'manager-session',
        modifiedAt: 0,
        messageId: 'm6',
      }),
    ).toBe(
      '/Users/me/.verdent/workspace/749268748912459776/memories/semantic/entities/projects/debounce/index.md',
    );
  });

  it('prefers the task owner workspace over a conflicting fallback', () => {
    const ownerWorkspace = {
      key: 'cloud:42:owner',
      projectId: 42,
      path: '/workspace/owner',
      transport: { file: { readFile: vi.fn() } },
    } as unknown as WorkspaceModel;
    const fallbackWorkspace = {
      key: 'local:7:fallback',
      projectId: 7,
      path: '/workspace/fallback',
      transport: { file: { readFile: vi.fn() } },
    } as unknown as WorkspaceModel;
    appControllerMock.projects = [
      {
        findSessionById: sessionId =>
          sessionId === 'worker-session' ? { id: sessionId } : undefined,
        findWorkspaceBySessionId: sessionId =>
          sessionId === 'worker-session' ? ownerWorkspace : undefined,
        path: ownerWorkspace.path,
        workspaces: [ownerWorkspace],
      },
    ];

    expect(
      resolveArtifactSourceWorkspace(
        { filePath: 'README.md', taskSessionId: 'worker-session' },
        '/workspace/fallback/README.md',
        fallbackWorkspace,
      ),
    ).toBe(ownerWorkspace);
  });

  it('uses the fallback only when no task or path owner can be resolved', () => {
    const fallbackWorkspace = {
      key: 'ssh:7:fallback',
      projectId: 7,
      path: '/workspace/fallback',
      transport: { file: { readFile: vi.fn() } },
    } as unknown as WorkspaceModel;

    expect(
      resolveArtifactSourceWorkspace(
        { filePath: 'README.md', taskSessionId: 'missing-session' },
        '/unowned/README.md',
        fallbackWorkspace,
      ),
    ).toBe(fallbackWorkspace);
  });

  it('uses the workspace with the longest matching path prefix when no task owner exists', () => {
    const shallowWorkspace = {
      key: 'local:1:shallow',
      projectId: 1,
      path: '/workspace',
      transport: { file: { readFile: vi.fn() } },
    } as unknown as WorkspaceModel;
    const nestedWorkspace = {
      key: 'cloud:2:nested',
      projectId: 2,
      path: '/workspace/packages/foo',
      transport: { file: { readFile: vi.fn() } },
    } as unknown as WorkspaceModel;
    appControllerMock.projects = [
      {
        findSessionById: () => undefined,
        path: '/workspace',
        workspaces: [shallowWorkspace],
      },
    ];
    appControllerMock.projects = [
      {
        findSessionById: () => undefined,
        path: '/workspace/packages/foo',
        workspaces: [nestedWorkspace],
      },
    ];

    expect(
      resolveArtifactSourceWorkspace(
        { filePath: 'README.md', taskSessionId: 'missing-session' },
        '/workspace/packages/foo/README.md',
      ),
    ).toBe(nestedWorkspace);
  });
});

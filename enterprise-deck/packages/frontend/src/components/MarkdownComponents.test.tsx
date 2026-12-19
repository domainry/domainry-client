import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { encodeKnowledgeCitationContextTitle } from '@verdent/core/services/Agent/KnowledgeCitationIntegrity';
import { runInAction } from 'mobx';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enterpriseIdentityModel } from '../models/EnterpriseIdentityModel';
import {
  ChatMessageContext,
  type ChatMessageContextValue,
} from './ChatMessage/context/ChatMessageContext';
import {
  CLICKABLE_INLINE_FILE_PATH_CLASS_NAME,
  classifyKnowledgeCitationFile,
  classifyKnowledgeCitationHref,
  countUniqueKnowledgeCitationDocuments,
  createMarkdownComponents,
  deduplicateKnowledgeCitationLinks,
  markdownComponents,
  resolveCloudWorkspaceFilePath,
  resolveFileHref,
} from './MarkdownComponents';
import {
  cachePathOpenability,
  getCachedPathOpenability,
} from './markdownPathOpenability';
import { previewMarkdownComponents } from './PreviewMarkdownComponents';

beforeEach(() => runInAction(() => {
  enterpriseIdentityModel.state = {
    status: 'signed_in', origin: 'http://127.0.0.1:8081',
    user: { userId: 'qa-user', name: 'QA' }, roles: [], permissions: [],
  };
}));

vi.mock('./CopyButton', () => ({
  CopyButton: () => null,
}));

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  getDocument: vi.fn(),
}));

describe('streaming markdown file probes', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('does not repeat checkPathType when streaming text rerenders the same link', async () => {
    let resolveProbe: ((value: 'file') => void) | undefined;
    const checkPathType = vi.fn(
      () =>
        new Promise<'file'>(resolve => {
          resolveProbe = resolve;
        }),
    );
    const contextValue = {
      project: {
        id: 91_001,
        sourceKind: 'local',
        type: 'local',
        path: '/workspace/project',
        transport: {
          file: {
            checkPathType,
          },
        },
      },
      workspace: {
        id: 'workspace-streaming-probe',
        key: 'local:project:91001:workspace:workspace-streaming-probe',
        path: '/workspace/project',
      },
    } as unknown as ChatMessageContextValue;
    const Anchor = markdownComponents.a as React.ElementType;
    const renderStreamingVersion = async (suffix: string) => {
      await act(async () => {
        root.render(
          <I18nProvider i18n={i18n}>
            <ChatMessageContext.Provider value={contextValue}>
              <div>
                <Anchor href='src/live.ts'>file</Anchor>
                {suffix}
              </div>
            </ChatMessageContext.Provider>
          </I18nProvider>,
        );
        await Promise.resolve();
      });
    };

    await renderStreamingVersion('');
    await renderStreamingVersion(' streaming');
    await renderStreamingVersion(' streaming content');

    expect(checkPathType).toHaveBeenCalledTimes(1);
    expect(checkPathType).toHaveBeenCalledWith(
      91_001,
      '/workspace/project/src/live.ts',
      'workspace-streaming-probe',
    );

    await act(async () => {
      resolveProbe?.('file');
      await Promise.resolve();
    });
  });
});

describe('markdown media links', () => {
  it('shows the video loading state while the local Blob URL is resolving', () => {
    const Anchor = markdownComponents.a as React.ElementType;
    const markup = renderToStaticMarkup(
      <Anchor href='/Users/demo/generated/video.mp4'>演示视频</Anchor>,
    );

    expect(markup).toContain('animate-pulse');
    expect(markup).not.toContain('<video');
    expect(markup).not.toContain('text-blue-500');
  });
});

describe('markdown browser links', () => {
  it.each([
    ['[Verdent](https://verdent.ai)', 'https://verdent.ai'],
    ['`https://verdent.ai`', 'https://verdent.ai'],
  ])('shows the blue Earth icon without loading remote images for %s', (content, href) => {
    const markup = renderToStaticMarkup(
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {content}
      </ReactMarkdown>,
    );

    expect(markup).toContain(`href="${href}"`);
    expect(markup).toContain('markdown-browser-link-icon');
    expect(markup).not.toContain('<img');
    expect(markup).toContain('text-blue-500');
  });

  it('keeps the blue Earth icon fallback for local URLs', () => {
    const markup = renderToStaticMarkup(
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {'http://localhost.:5603/api'}
      </ReactMarkdown>,
    );

    expect(markup).toContain('markdown-browser-link-icon');
    expect(markup).not.toContain('<img');
    expect(markup).toContain('text-blue-500');
  });

  it('keeps emphasized links at normal font weight', () => {
    const markup = renderToStaticMarkup(
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {'**[Verdent](https://verdent.ai)**'}
      </ReactMarkdown>,
    );

    expect(markup).toContain('font-normal');
    expect(markup).toContain('[&amp;_strong]:font-normal');
  });
});

describe('knowledge citation references', () => {
  const knowledgeOrigin = 'http://127.0.0.1:8080';
  const deepLink = `${knowledgeOrigin}/?knowledge_library=klib_one&knowledge_kind=shared&knowledge_page=kpage_one&knowledge_mode=read`;

  it('recognizes complete Knowledge references and trusted Feishu document links', () => {
    expect(classifyKnowledgeCitationHref(deepLink)).toBe('verdent_knowledge');
    expect(classifyKnowledgeCitationHref(
      'https://cybercreate.feishu.cn/wiki/TkDCwUODgi6tKlktAhLcvy33nTc',
    )).toBe('feishu');
    expect(classifyKnowledgeCitationHref(
      'filez://ent/roadmap.docx?neid=node-1&nsid=space-1',
    )).toBe('filez');
    expect(classifyKnowledgeCitationHref(
      'verdent-knowledge://retrieval/document?provider=api_push&space_id=space-one&doc_id=doc-one',
    )).toBe('api_push');
    expect(classifyKnowledgeCitationHref(
      'https://example.com/?knowledge_library=klib_one&knowledge_page=kpage_one&knowledge_mode=read',
    )).toBeNull();
  });

  it('counts unique cited documents instead of passage-level occurrences', () => {
    const first = 'filez://ent/operations/runbook.pdf?neid=document-1&nsid=space-1';
    const second = 'filez://ent/operations/checklist.docx?neid=document-2&nsid=space-1';
    expect(countUniqueKnowledgeCitationDocuments([
      `[runbook page 2](${first})`,
      `[runbook page 5](${first})`,
      '```md',
      `[ignored example](${second})`,
      '```',
    ].join('\n'))).toBe(1);
    expect(countUniqueKnowledgeCitationDocuments([
      `[runbook](${first})`,
      `[checklist](${second})`,
    ].join('\n'))).toBe(2);
    expect(deduplicateKnowledgeCitationLinks([
      `[runbook page 2](${first})`,
      `[runbook page 5](${first})`,
      `[checklist](${second})`,
    ].join('\n'))).toBe([
      `[runbook page 2](${first})`,
      'runbook page 5',
      `[checklist](${second})`,
    ].join('\n'));
  });

  it('renders multiple cited documents as compact clickable file references', () => {
    const first = deepLink;
    const second = deepLink.replace('kpage_one', 'kpage_two');
    const components = createMarkdownComponents({ knowledgeCitationDisplayMode: 'compact' });
    const markup = renderToStaticMarkup(
      <I18nProvider i18n={i18n}>
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
          {[`[runbook.pdf](${first})`, `[checklist.docx](${second})`].join('\n\n')}
        </ReactMarkdown>
      </I18nProvider>,
    );
    expect(markup.match(/data-knowledge-citation-display="compact"/g)).toHaveLength(2);
    expect(markup).not.toContain('knowledge-citation-original-preview');
  });

  it('preserves punctuation between inline knowledge file references', () => {
    const first = deepLink;
    const second = deepLink.replace('kpage_one', 'kpage_two');
    const components = createMarkdownComponents({ knowledgeCitationDisplayMode: 'compact' });
    const markup = renderToStaticMarkup(
      <I18nProvider i18n={i18n}>
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
          {`来源：[runbook.pdf](${first})\n、[checklist.docx](${second})`}
        </ReactMarkdown>
      </I18nProvider>,
    );
    expect(markup.match(/data-testid="knowledge-citation-card"/g)).toHaveLength(2);
    expect(markup).toContain('、');
    expect(markup).toContain('来源：');
  });

  it('renders API Push documents as inline references without loading feed previews', () => {
    const citationURL = 'verdent-knowledge://retrieval/document?provider=api_push&space_id=space-one&doc_id=doc-one';
    const context = {
      provider: 'api_push' as const,
      spaceId: 'space-one',
      docId: 'doc-one',
      recordId: 'record-one',
      snippet: '命中的部署窗口为周三凌晨。',
      anchor: { line_range: [40, 42] },
    };
    const Anchor = markdownComponents.a as React.ElementType;
    const markup = renderToStaticMarkup(
      <I18nProvider i18n={i18n}>
        <Anchor href={citationURL} title={encodeKnowledgeCitationContextTitle(context)}>
          deployment.txt
        </Anchor>
      </I18nProvider>,
    );

    expect(markup).toContain('data-knowledge-citation-kind="api_push"');
    expect(markup).toContain('data-knowledge-citation-layout="inline"');
    expect(markup).toContain('text-blue-500');
    expect(markup).not.toContain('knowledge-citation-preview');
    expect(markup).not.toContain('命中的部署窗口为周三凌晨。');
  });

  it('keeps a PDF visual match inline because the cited source is not an image file', () => {
    const citationURL = 'filez://ent/server-guide.pdf?neid=node-visual&nsid=space-1';
    const context = {
      provider: 'filez' as const,
      spaceId: 'space-1',
      docId: 'doc-visual',
      recordId: 'record-visual',
      matchType: 'image' as const,
      pageNumber: 49,
      visualPreviewURL: `http://127.0.0.1:8080/api/enterprise/knowledge/assets/${'b'.repeat(64)}/preview`,
      visualMimeType: 'image/png',
      visualWidth: 1362,
      visualHeight: 312,
      anchor: { page: 49 },
    };
    const Anchor = markdownComponents.a as React.ElementType;
    const markup = renderToStaticMarkup(
      <I18nProvider i18n={i18n}>
        <Anchor href={citationURL} title={encodeKnowledgeCitationContextTitle(context)}>
          server-guide.pdf
        </Anchor>
      </I18nProvider>,
    );

    expect(markup).toContain('data-knowledge-citation-file-kind="pdf"');
    expect(markup).toContain('data-knowledge-citation-layout="inline"');
    expect(markup).not.toContain('knowledge-citation-visual-match');
    expect(markup).not.toContain('<img');
  });

  it('keeps a Filez document inline without resolving preview bytes in the feed', async () => {
    const citationURL = 'filez://ent/roadmap.docx?neid=node-1&nsid=space-1';
    const invoke = vi.spyOn(window.verdentIPC, 'invoke');
    const Anchor = markdownComponents.a as React.ElementType;
    const container = document.createElement('div');
    const root = createRoot(container);
    document.body.appendChild(container);
    try {
      await act(async () => {
        root.render(
          <I18nProvider i18n={i18n}>
            <Anchor href={citationURL}>roadmap.docx</Anchor>
          </I18nProvider>,
        );
        await Promise.resolve();
        await new Promise(resolve => setTimeout(resolve, 0));
      });
      expect(container.querySelector('[data-testid="knowledge-citation-preview"]')).toBeNull();
      expect(container.querySelector('[data-testid="knowledge-citation-card"]')?.getAttribute('data-knowledge-citation-layout')).toBe('inline');
      expect(invoke).not.toHaveBeenCalled();
    } finally {
      await act(async () => root.unmount());
      container.remove();
      invoke.mockRestore();
    }
  });

  it('does not resolve a Filez presentation while rendering the feed', async () => {
    const citationURL = 'filez://ent/release-plan.pptx?neid=node-expiring&nsid=space-1';
    const invoke = vi.spyOn(window.verdentIPC, 'invoke');
    const Anchor = markdownComponents.a as React.ElementType;
    const container = document.createElement('div');
    const root = createRoot(container);
    document.body.appendChild(container);
    try {
      await act(async () => {
        root.render(
          <I18nProvider i18n={i18n}>
            <Anchor href={citationURL}>release-plan.pptx</Anchor>
          </I18nProvider>,
        );
        await Promise.resolve();
        await new Promise(resolve => setTimeout(resolve, 0));
      });
      expect(container.querySelector('[data-testid="knowledge-citation-card"]')?.getAttribute('data-knowledge-citation-file-kind')).toBe('presentation');
      expect(container.querySelector('[data-testid="knowledge-citation-preview"]')).toBeNull();
      expect(invoke).not.toHaveBeenCalled();
    } finally {
      await act(async () => root.unmount());
      container.remove();
      invoke.mockRestore();
    }
  });

  it('keeps generic Filez files inline and defers authorization until click', () => {
    const Anchor = markdownComponents.a as React.ElementType;
    const invoke = vi.spyOn(window.verdentIPC, 'invoke');
    const markup = renderToStaticMarkup(
      <I18nProvider i18n={i18n}>
        <Anchor href='filez://ent/archive.zip?neid=node-2&nsid=space-1'>archive.zip</Anchor>
      </I18nProvider>,
    );

    expect(markup).toContain('data-knowledge-citation-file-kind="archive"');
    expect(markup).toContain('data-knowledge-citation-layout="inline"');
    expect(markup).not.toContain('knowledge-citation-preview');
    expect(invoke).not.toHaveBeenCalled();
    invoke.mockRestore();
  });

  it.each([
    ['roadmap.pptx', 'presentation'],
    ['requirements.pdf', 'pdf'],
    ['metrics.xlsx', 'spreadsheet'],
    ['release-notes.md', 'markdown'],
    ['architecture.png', 'image'],
    ['demo.mp4', 'video'],
    ['wiki page', 'knowledge_page'],
  ] as const)('classifies %s as %s', (title, expected) => {
    expect(classifyKnowledgeCitationFile(title, deepLink)).toBe(expected);
  });


  it.each([
    ['verdent_knowledge', deepLink],
    ['feishu', 'https://cybercreate.feishu.cn/wiki/TkDCwUODgi6tKlktAhLcvy33nTc'],
  ] as const)('keeps %s documents inline without fetching original content in the feed', (provider, href) => {
    const invoke = vi.spyOn(window.verdentIPC, 'invoke');
    const Anchor = markdownComponents.a as React.ElementType;
    const markup = renderToStaticMarkup(
      <I18nProvider i18n={i18n}>
        <Anchor href={href}>qa-upload.txt</Anchor>
      </I18nProvider>,
    );

    expect(markup).toContain(`data-knowledge-citation-kind="${provider}"`);
    expect(markup).toContain('data-knowledge-citation-layout="inline"');
    expect(markup).not.toContain('knowledge-citation-preview');
    expect(invoke).not.toHaveBeenCalled();
    invoke.mockRestore();
  });

  it('keeps non-image citations in a paragraph and gives image previews a block wrapper', () => {
    const components = createMarkdownComponents({ markdownSource: deepLink });
    const documentMarkup = renderToStaticMarkup(
      <I18nProvider i18n={i18n}>
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
          {`依据文件：[QA whiteboard](${deepLink})`}
        </ReactMarkdown>
      </I18nProvider>,
    );
    const imageHref = deepLink.replace('kpage_one', 'kpage_image');
    const imageMarkup = renderToStaticMarkup(
      <I18nProvider i18n={i18n}>
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={createMarkdownComponents({ markdownSource: imageHref })}>
          {`[architecture.png](${imageHref})`}
        </ReactMarkdown>
      </I18nProvider>,
    );

    expect(documentMarkup).toContain('<p');
    expect(documentMarkup).toContain('data-knowledge-citation-layout="inline"');
    expect(imageMarkup).toContain('<div');
    expect(imageMarkup).toContain('data-knowledge-citation-layout="visual"');
  });
});

describe('markdown external links', () => {
  it.each([
    'https://example.com/document',
    'feishu://docx/CYiPdJ37DoTXv9xcXHVckZ4cnjb?node_token=TkDCwUODgi6tKlktAhLcvy33nTc',
    'lark://docx/CYiPdJ37DoTXv9xcXHVckZ4cnjb?node_token=TkDCwUODgi6tKlktAhLcvy33nTc',
  ])('opens a web or allowlisted application link through system-browser IPC: %s', async href => {
    const invoke = vi
      .spyOn(window.verdentIPC, 'invoke')
      .mockResolvedValue({ success: true, data: undefined });
    const Anchor = markdownComponents.a as React.ElementType;
    const testContainer = document.createElement('div');
    const testRoot = createRoot(testContainer);
    document.body.appendChild(testContainer);

    await act(async () => {
      testRoot.render(
        <I18nProvider i18n={i18n}>
          <Anchor href={href}>业务经营周报</Anchor>
        </I18nProvider>,
      );
      await Promise.resolve();
    });

    const anchor = testContainer.querySelector('a');
    expect(anchor?.getAttribute('href')).toBe(href);

    await act(async () => {
      anchor?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      await Promise.resolve();
    });

    expect(invoke).toHaveBeenCalledWith('verdent:file:openExternal', href);
    await act(async () => testRoot.unmount());
    testContainer.remove();
    invoke.mockRestore();
  });

  it.each([
    'https://cybercreate.feishu.cn/wiki/TkDCwUODgi6tKlktAhLcvy33nTc',
    'http://127.0.0.1:8080/?knowledge_library=klib_test&knowledge_kind=shared&knowledge_page=kpage_test&knowledge_mode=read',
  ])('renders a trusted document URL as an inline knowledge reference: %s', href => {
    const Anchor = markdownComponents.a as React.ElementType;
    const markup = renderToStaticMarkup(
      <I18nProvider i18n={i18n}>
        <Anchor href={href}>业务经营周报</Anchor>
      </I18nProvider>,
    );

    expect(markup).toContain('data-testid="knowledge-citation-card"');
    expect(markup).toContain('data-knowledge-citation-layout="inline"');
  });

  it('does not render a credential-bearing external application link as clickable', () => {
    const Anchor = markdownComponents.a as React.ElementType;
    const markup = renderToStaticMarkup(
      <I18nProvider i18n={i18n}>
        <Anchor href='feishu://user:password@docx/document-token'>危险引用</Anchor>
      </I18nProvider>,
    );

    expect(markup).not.toContain('<a');
    expect(markup).toContain('危险引用');
  });
});

describe('inline link presentation', () => {
  it('uses the regular text font for links', () => {
    expect(CLICKABLE_INLINE_FILE_PATH_CLASS_NAME).not.toContain('font-mono');
    expect(CLICKABLE_INLINE_FILE_PATH_CLASS_NAME).not.toContain('text-[13px]');
    expect(CLICKABLE_INLINE_FILE_PATH_CLASS_NAME).toContain('font-sans');
  });

  it('aligns link icons with the text center', () => {
    expect(CLICKABLE_INLINE_FILE_PATH_CLASS_NAME).toContain('mx-0.5');
    const markup = renderToStaticMarkup(
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {'[file](./demo.json) [web](https://verdent.ai)'}
      </ReactMarkdown>,
    );

    expect(markup).toContain('align-[-0.18em]');
  });

  it('preserves file-link wrapper parentheses and adds breathing room', () => {
    const components = createMarkdownComponents({
      markdownSource: '/Users/demo/project/classic/index.html\n正文（`classic/index.html`）继续',
    });
    const markup = renderToStaticMarkup(
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {'正文（`classic/index.html`）继续'}
      </ReactMarkdown>,
    );

    expect(markup).toContain('正文（');
    expect(markup).toContain('）继续');
    expect(CLICKABLE_INLINE_FILE_PATH_CLASS_NAME).toContain('mx-0.5');
  });

  it('keeps prose outside an automatically detected URL', () => {
    const markup = renderToStaticMarkup(
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {'后端 http://localhost:5603/api（Vite 代理 /api，均返回 200）'}
      </ReactMarkdown>,
    );

    expect(markup).toContain('href="http://localhost:5603/api"');
    expect(markup).not.toContain('href="http://localhost:5603/api%EF%BC%88Vite"');
    expect(markup).toContain('（Vite 代理 /api，均返回 200）');
  });

  it('keeps an explicit link label and its query string intact', () => {
    const markup = renderToStaticMarkup(
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {'[搜索结果](https://example.com/search?q=你好，世界)'}
      </ReactMarkdown>,
    );

    expect(markup).toContain(
      'href="https://example.com/search?q=%E4%BD%A0%E5%A5%BD%EF%BC%8C%E4%B8%96%E7%95%8C"',
    );
    expect(markup).toContain('搜索结果');
  });

  it('does not decode percent-encoded reserved characters in an explicit href', () => {
    const markup = renderToStaticMarkup(
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {'[link](https://example.com/a%2Fb%3Fc)'}
      </ReactMarkdown>,
    );

    expect(markup).toContain('href="https://example.com/a%2Fb%3Fc"');
  });
});

describe('inline code presentation', () => {
  it.each([
    ['`(Vite 代理 /api，均返回 200)`', '(Vite 代理 /api，均返回 200)'],
    ['`（Vite 代理 /api，均返回 200）`', '（Vite 代理 /api，均返回 200）'],
    ['`(foo)`', '(foo)'],
  ])('keeps inline code content unchanged, including wrapper parentheses', (content, expected) => {
    const markup = renderToStaticMarkup(
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {content}
      </ReactMarkdown>,
    );

    expect(markup).toContain(`>${expected}</code>`);
  });
});

describe('resolveFileHref', () => {
  const origin: Parameters<typeof resolveFileHref>[1] = {
    workspaceId: 'workspace-1',
    servicesKey: 'cloud:1:workspace-1',
    probeWorkspaceId: 'workspace-1',
    projectId: 1,
    projectSource: 'cloud' as const,
    canOpenPathInSystem: false,
    basePath: '/workspace/knowmore',
    fileTreeVisible: false,
    transport: {
      file: {
        getHomeDir: vi.fn(),
      },
    },
  };

  it('does not relocate Desktop file URIs', async () => {
    await expect(
      resolveFileHref('file:///Users/a1234/Documents/knowmore/report.md', {
        ...origin,
        projectSource: 'local',
      }),
    ).resolves.toBe('/Users/a1234/Documents/knowmore/report.md');
  });
});

describe('resolveCloudWorkspaceFilePath', () => {
  it('relocates a host path into the Cloud container workspace', () => {
    expect(
      resolveCloudWorkspaceFilePath(
        '/Users/a1234/Documents/knowmore/SaaSBench评测机制设计总结.md',
        '/workspace/knowmore',
      ),
    ).toBe('/workspace/knowmore/SaaSBench评测机制设计总结.md');
  });

  it('keeps an existing Cloud container path unchanged', () => {
    expect(
      resolveCloudWorkspaceFilePath(
        '/workspace/knowmore/docs/report.md',
        '/workspace/knowmore',
      ),
    ).toBe('/workspace/knowmore/docs/report.md');
  });

  it('does not guess a Cloud path when the workspace directory is absent', () => {
    expect(
      resolveCloudWorkspaceFilePath(
        '/Users/a1234/Documents/other/report.md',
        '/workspace/knowmore',
      ),
    ).toBe('/Users/a1234/Documents/other/report.md');
  });
});

describe('markdown list spacing', () => {
  it('keeps block spacing symmetric and item spacing on the list container', () => {
    const OrderedList = markdownComponents.ol as React.ElementType;
    const ListItem = markdownComponents.li as React.ElementType;
    const markup = renderToStaticMarkup(
      <OrderedList>
        <ListItem>第一项</ListItem>
        <ListItem>第二项</ListItem>
      </OrderedList>,
    );

    expect(markup).toContain('mt-4 mb-4');
    expect(markup).toContain('[&amp;&gt;li+li]:mt-2');
    expect(markup).toContain('class="m-0 text-[14px]');
    expect(markup).toContain('leading-[22px]');
    expect(markup).not.toContain('first:mt-0');
  });

  it('preserves standard unordered-list markers', () => {
    const markup = renderToStaticMarkup(
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {'- **Direction control**: direct reversal is rejected.\n- **Collision detection**: walls end the game.'}
      </ReactMarkdown>,
    );

    expect(markup).toContain('list-disc');
    expect(markup).toContain('<li class="m-0 text-[14px]');
    expect(markup).not.toContain('list-none');
  });

  it('preserves GFM task-list semantics without rendering a second bullet', () => {
    const markup = renderToStaticMarkup(
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {'- [x] Parsed\n- [ ] Pending'}
      </ReactMarkdown>,
    );

    expect(markup).toContain('contains-task-list');
    expect(markup).toContain('task-list-item');
    expect(markup).toContain('list-none');
    expect(markup).toContain('type="checkbox"');
    expect(markup).toContain('checked=""');
    expect(markup).toContain('disabled=""');
  });

  it('preserves GFM task-list semantics in preview and tool markdown', () => {
    const markup = renderToStaticMarkup(
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={previewMarkdownComponents}
      >
        {'- [x] Ready\n- [ ] Waiting'}
      </ReactMarkdown>,
    );

    expect(markup).toContain('contains-task-list');
    expect(markup).toContain('task-list-item');
    expect(markup).toContain('list-none');
    expect(markup).toContain('type="checkbox"');
  });

  it('keeps markdown images valid inside paragraph content', () => {
    const markup = renderToStaticMarkup(
      <I18nProvider i18n={i18n}>
        <ReactMarkdown components={markdownComponents}>
          {'![Preview](https://example.com/image.png)'}
        </ReactMarkdown>
      </I18nProvider>,
    );

    expect(markup).not.toContain('<p><div');
    expect(markup).toContain('class="group relative my-2 block');
    expect(markup).toContain('<img src="https://example.com/image.png"');
  });
});

describe('markdown body rhythm', () => {
  it('uses 14px type with 22px line height and 20px paragraph spacing', () => {
    const Paragraph = markdownComponents.p as React.ElementType;
    const markup = renderToStaticMarkup(<Paragraph>正文</Paragraph>);

    expect(markup).toContain('mb-5');
    expect(markup).toContain('text-[14px]');
    expect(markup).toContain('leading-[22px]');
    expect(markup).toContain('last:mb-0');
  });
});

describe('markdown table styling', () => {
  it('reuses the flat table style with horizontal row separators', () => {
    const Table = markdownComponents.table as React.ElementType;
    const TableHead = markdownComponents.thead as React.ElementType;
    const TableBody = markdownComponents.tbody as React.ElementType;
    const TableHeaderCell = markdownComponents.th as React.ElementType;
    const markup = renderToStaticMarkup(
      <Table>
        <TableHead>
          <tr>
            <TableHeaderCell>文件</TableHeaderCell>
          </tr>
        </TableHead>
        <TableBody>
          <tr>
            <td>index.html</td>
          </tr>
          <tr>
            <td>style.css</td>
          </tr>
        </TableBody>
      </Table>,
    );

    expect(markdownComponents.table).toBe(previewMarkdownComponents.table);
    expect(markdownComponents.thead).toBe(previewMarkdownComponents.thead);
    expect(markdownComponents.tbody).toBe(previewMarkdownComponents.tbody);
    expect(markup).toContain('group relative my-4');
    expect(markup).toContain('overflow-x-auto');
    expect(markup).toContain('[&amp;&gt;tr]:border-b');
    expect(markup).toContain('border-black-clear-10-v2');
    expect(markup).toContain('[&amp;&gt;tr+tr]:border-t-[0.5px]');
    expect(markup).toContain('px-3 py-2');
    expect(markup).toContain('text-[14px]');
    expect(markup).toContain('leading-5');
    expect(markup).not.toContain('rounded-');
    expect(markup).not.toContain('bg-');
  });
});

describe('clickable inline file path styling', () => {
  it('keeps the link affordance without rendering an inline-code background', () => {
    expect(CLICKABLE_INLINE_FILE_PATH_CLASS_NAME).toContain('cursor-pointer');
    expect(CLICKABLE_INLINE_FILE_PATH_CLASS_NAME).toContain('underline');
    expect(CLICKABLE_INLINE_FILE_PATH_CLASS_NAME).not.toContain('bg-');
    expect(CLICKABLE_INLINE_FILE_PATH_CLASS_NAME).not.toContain('rounded-');
    expect(CLICKABLE_INLINE_FILE_PATH_CLASS_NAME).not.toContain('px-');
    expect(CLICKABLE_INLINE_FILE_PATH_CLASS_NAME).not.toContain('py-');
  });

  it('reuses an openable result for both raw and resolved path aliases', () => {
    const identity = {
      projectSource: 'local' as const,
      projectId: 987654321,
      workspaceId: 'streaming-markdown-cache-test',
    };

    cachePathOpenability(
      identity,
      ['src/components/Container.tsx', '/workspace/src/components/Container.tsx'],
      true,
    );

    expect(getCachedPathOpenability(identity, 'src/components/Container.tsx')).toBe(true);
    expect(
      getCachedPathOpenability(identity, '/workspace/src/components/Container.tsx'),
    ).toBe(true);
  });
});

describe('streaming markdown code blocks', () => {
  it('keeps expansion state when streamed code changes or the markdown tree remounts', () => {
    const expansionState = new Map<string, boolean>();
    let markdownSource = '```markdown\n# Title\nfirst line\nsecond line';
    const components = createMarkdownComponents({
      markdownSource: () => markdownSource,
      codeBlockExpansion: {
        get: key => expansionState.get(key),
        set: (key, expanded) => expansionState.set(key, expanded),
      },
    });
    const Pre = components.pre as React.ElementType;
    const initialPreComponent = components.pre;

    const renderCodeBlock = (code: string) =>
      Pre({
        children: <code className='language-markdown'>{code}</code>,
      }) as React.ReactElement<{
        initialExpanded?: boolean;
        onExpandedChange?: (expanded: boolean) => void;
      }>;

    const streamedCode = '# Title\nfirst line\nsecond line\nthird line\n';
    const firstRender = renderCodeBlock(streamedCode);
    expect(firstRender.props.initialExpanded).toBeUndefined();

    firstRender.props.onExpandedChange?.(true);
    markdownSource += '\nthird line\nfourth line\n```';

    const nextStreamingRender = renderCodeBlock(`${streamedCode}fourth line\n`);
    expect(components.pre).toBe(initialPreComponent);
    expect(nextStreamingRender.props.initialExpanded).toBe(true);

    const finalTreeRender = renderCodeBlock(`${streamedCode}fourth line\nfifth line\n`);
    expect(finalTreeRender.props.initialExpanded).toBe(true);
  });
});

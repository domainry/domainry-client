import { describe, expect, it } from 'vitest';

import {
  collectMyCreations,
  collectMyCreationsFromWorkingTree,
  collectVisibleMyCreationsForTurn,
  resolveLatestWebsiteCreationTurnIndex,
} from './collectMyCreations';

const older = '<summary>```json\n{"artifacts":{"Websites":["/tmp/old.html"]}}\n```</summary>';
const newer = '<summary>```json\n{"artifacts":{"Websites":["/tmp/new.html"]}}\n```</summary>';
const visibleNewer = 'Created file: `/tmp/new.html`';

describe('collectMyCreations', () => {
  it('only reads root text after the last root tool call', () => {
    expect(
      collectMyCreations([
        { type: 'view', textType: 'text', text: older },
        { type: 'toolCall', toolResult: '' },
        { type: 'view', textType: 'text', text: visibleNewer },
      ]),
    ).toEqual([{ path: '/tmp/new.html', category: 'Websites' }]);
  });

  it('does not include the last root tool result', () => {
    expect(
      collectMyCreations([
        { type: 'toolCall', toolResult: newer },
        { type: 'view', textType: 'thinking', text: older },
      ]),
    ).toEqual([]);
  });

  it('keeps only following visible text after the last root tool call', () => {
    expect(
      collectMyCreations([
        { type: 'toolCall', toolResult: older },
        { type: 'view', textType: 'text', text: visibleNewer },
      ]),
    ).toEqual([{ path: '/tmp/new.html', category: 'Websites' }]);
  });

  it('can read only text after the last root tool call for work sessions', () => {
    expect(
      collectMyCreationsFromWorkingTree([
        { type: 'toolCall', toolResult: older },
        { type: 'view', textType: 'text', text: visibleNewer },
      ]),
    ).toEqual([{ path: '/tmp/new.html', category: 'Websites' }]);
  });

  it('ignores hidden summary artifacts for work session visible-text parsing', () => {
    expect(
      collectMyCreationsFromWorkingTree([
        { type: 'toolCall', toolResult: '' },
        {
          type: 'view',
          textType: 'text',
          text: 'Visible link: `/tmp/new.html`\n<summary>```json\n{"artifacts":{"Files":["/tmp/folder"]}}\n```</summary>',
        },
      ]),
    ).toEqual([{ path: '/tmp/new.html', category: 'Websites' }]);
  });

  it('keeps html artifacts, drops documents/data/files/images/folders', () => {
    expect(
      collectMyCreationsFromWorkingTree([
        { type: 'toolCall', toolResult: '' },
        {
          type: 'view',
          textType: 'text',
          text: [
            'Site: `/tmp/site.html`',
            'Doc: `/tmp/note.pdf`',
            'Data: `/tmp/data.csv`',
            'Image: `/tmp/pic.png`',
            'Zip: `/tmp/bundle.zip`',
            'Folder: `/tmp/output/`',
          ].join('\n'),
        },
      ]),
    ).toEqual([{ path: '/tmp/site.html', category: 'Websites' }]);
  });

  it('keeps only the last successful browser preview URL', () => {
    expect(
      collectMyCreationsFromWorkingTree([
        {
          type: 'toolCall',
          toolName: 'open_in_browser',
          toolStatus: 'success',
          toolInput: { url: 'https://demo.preview.verdent.ai', title: 'Demo Site' },
        },
        {
          type: 'toolCall',
          toolName: 'open_in_browser',
          toolStatus: 'success',
          toolInput: { url: 'file:///tmp/site.html' },
          toolResult: JSON.stringify({
            routes: [
              { path: '/', label: 'Home' },
              { path: '/settings', label: 'Settings' },
            ],
          }),
        },
      ]),
    ).toEqual([
      {
        type: 'url',
        url: 'file:///tmp/site.html',
        routes: [
          { path: '/', label: 'Home' },
          { path: '/settings', label: 'Settings' },
        ],
        previewToolName: 'open_in_browser',
        projectSource: 'local',
        category: 'Websites',
      },
    ]);
  });

  it('keeps only the last browser preview when text and earlier previews reference the same site', () => {
    expect(
      collectMyCreationsFromWorkingTree([
        {
          type: 'toolCall',
          toolName: 'open_in_browser',
          toolStatus: 'success',
          toolInput: {
            url: 'file:///Users/admin/work/eval_kimi_k3v2/index.html',
            title: 'Hexagon Snake Race',
          },
        },
        {
          type: 'toolCall',
          toolName: 'open_in_browser',
          toolStatus: 'success',
          toolInput: {
            url: 'http://127.0.0.1:8931/index.html',
            title: 'Hexagon Snake Race',
          },
        },
        {
          type: 'view',
          textType: 'text',
          text: 'Created: `/Users/admin/work/eval_kimi_k3v2/index.html`',
        },
      ]),
    ).toEqual([
      {
        type: 'url',
        url: 'http://127.0.0.1:8931/index.html',
        title: 'Hexagon Snake Race',
        previewToolName: 'open_in_browser',
        projectSource: 'local',
        category: 'Websites',
      },
    ]);
  });

  it('keeps the last allowed successful preview when later browser calls are not feed previews', () => {
    expect(
      collectMyCreationsFromWorkingTree([
        {
          type: 'toolCall',
          toolName: 'open_in_browser',
          toolStatus: 'success',
          toolInput: {
            url: 'https://project.preview.verdent.ai/valid',
            title: 'Valid Preview',
          },
        },
        {
          type: 'toolCall',
          toolName: 'open_in_browser',
          toolStatus: 'success',
          toolInput: { url: 'https://linear.app/verdent/issue/VER-9511' },
        },
        {
          type: 'toolCall',
          toolName: 'open_in_browser',
          toolStatus: 'success',
          toolInput: { url: 'not-a-url' },
        },
        {
          type: 'toolCall',
          toolName: 'web_open_in_browser',
          toolStatus: 'error',
          toolInput: { url: 'https://project.preview.verdent.ai/error' },
        },
      ]),
    ).toEqual([
      {
        type: 'url',
        url: 'https://project.preview.verdent.ai/valid',
        title: 'Valid Preview',
        previewToolName: 'open_in_browser',
        projectSource: 'local',
        category: 'Websites',
      },
    ]);
  });

  it('keeps visible HTML files when there is no valid successful browser preview', () => {
    expect(
      collectMyCreationsFromWorkingTree([
        {
          type: 'toolCall',
          toolName: 'open_in_browser',
          toolStatus: 'success',
          toolInput: { url: 'not-a-url' },
        },
        {
          type: 'view',
          textType: 'text',
          text: ['Created: `/tmp/site.html`', 'Created: `/tmp/other.html`'].join('\n'),
        },
      ]),
    ).toEqual([
      { path: '/tmp/site.html', category: 'Websites' },
      { path: '/tmp/other.html', category: 'Websites' },
    ]);
  });

  it('collects a website from a successful structured file write', () => {
    expect(
      collectMyCreationsFromWorkingTree([
        {
          type: 'toolCall',
          toolName: 'file_write',
          toolStatus: 'success',
          toolInput: { file_path: '/workspace/snake.html' },
        },
        {
          type: 'toolCall',
          toolName: 'file_write',
          toolStatus: 'error',
          toolInput: { file_path: '/workspace/failed.html' },
        },
      ]),
    ).toEqual([{ path: '/workspace/snake.html', category: 'Websites' }]);
  });

  it.each([
    'https://site.preview.verdent.ai/',
    'https://site.dev-preview.verdent.ai/',
    'https://site.fenji-preview.verdent.ai/',
    'https://published.verdent.app/',
    'http://localhost:4174/',
    'http://app.localhost:4174/',
    'http://127.0.0.1:8931/',
    'http://[::1]:4174/',
    'http://0.0.0.0:4174/',
    'file:///tmp/site.html',
  ])('keeps browser preview cards for allowed project URL %s', url => {
    expect(
      collectMyCreationsFromWorkingTree([
        {
          type: 'toolCall',
          toolName: 'open_in_browser',
          toolStatus: 'success',
          toolInput: { url },
        },
      ]),
    ).toMatchObject([{ type: 'url', url, category: 'Websites' }]);
  });

  it('drops external browser URLs and falls back to visible HTML files', () => {
    expect(
      collectMyCreationsFromWorkingTree([
        {
          type: 'toolCall',
          toolName: 'open_in_browser',
          toolStatus: 'success',
          toolInput: {
            url: 'https://linear.app/verdent/issue/VER-9511',
            title: 'VER-9511',
          },
        },
        {
          type: 'view',
          textType: 'text',
          text: 'Created: `/tmp/site.html`',
        },
      ]),
    ).toEqual([{ path: '/tmp/site.html', category: 'Websites' }]);
  });

  it('collects cloud browser preview URLs via web_open_in_browser', () => {
    expect(
      collectMyCreationsFromWorkingTree(
        [
          {
            type: 'toolCall',
            toolName: 'web_open_in_browser',
            toolStatus: 'success',
            toolInput: { url: 'https://app.preview.verdent.ai', title: 'Cloud App' },
            toolResult: JSON.stringify({
              url: 'https://app.preview.verdent.ai/scoped-app',
              title: 'Scoped Cloud App',
              routes: [{ path: '/', label: 'Cloud Home' }],
            }),
          },
        ],
        'cloud',
      ),
    ).toEqual([
      {
        type: 'url',
        url: 'https://app.preview.verdent.ai/scoped-app',
        title: 'Scoped Cloud App',
        routes: [{ path: '/', label: 'Cloud Home' }],
        previewToolName: 'web_open_in_browser',
        projectSource: 'cloud',
        category: 'Websites',
      },
    ]);
  });

  it('ignores browser preview calls that have not succeeded', () => {
    expect(
      collectMyCreationsFromWorkingTree([
        {
          type: 'toolCall',
          toolName: 'open_in_browser',
          toolStatus: 'calling',
          toolInput: { url: 'http://localhost:4174/calling' },
        },
        {
          type: 'toolCall',
          toolName: 'open_in_browser',
          toolStatus: 'streaming',
          toolInput: { url: 'http://127.0.0.1:8931/streaming' },
        },
        {
          type: 'toolCall',
          toolName: 'open_in_browser',
          toolStatus: 'error',
          toolInput: { url: 'https://app.preview.verdent.ai/error' },
        },
        {
          type: 'toolCall',
          toolName: 'web_open_in_browser',
          toolStatus: 'error',
          toolInput: { url: 'https://app.fenji-preview.verdent.ai/error' },
        },
      ]),
    ).toEqual([]);
  });
});

describe('latest website creation ownership', () => {
  const turn = (id: number, wip = false) =>
    ({
      userMessageId: id,
      wip,
      agentWorkingTree: { messages: [] },
    }) as never;
  const collector = (candidate: { userMessageId: number | null }) => {
    if (candidate.userMessageId === 1 || candidate.userMessageId === 3) {
      return [{ path: `/tmp/site-${candidate.userMessageId}.html`, category: 'Websites' }] as const;
    }
    if (candidate.userMessageId === 2) {
      return [{ path: '/tmp/report.pdf', category: 'Documents' }] as const;
    }
    if (candidate.userMessageId === 4) {
      return [
        { type: 'url', url: 'https://example.com/docs', category: 'Websites' },
      ] as const;
    }
    if (candidate.userMessageId === 5) {
      return [
        {
          type: 'url',
          url: 'https://preview.example.com/site',
          category: 'Websites',
        },
      ] as const;
    }
    return [];
  };

  it('selects only the latest completed website turn', () => {
    const resolve = (turns: ReturnType<typeof turn>[]) =>
      resolveLatestWebsiteCreationTurnIndex(turns, 'local', collector);

    expect(resolve([turn(1), turn(2)])).toBe(0);
    expect(resolve([turn(1), turn(2), turn(3)])).toBe(2);
    expect(resolve([turn(1), turn(3, true)])).toBe(0);
    expect(resolve([turn(2), turn(3, true)])).toBeNull();
    expect(resolve([turn(1), turn(4)])).toBe(1);
    expect(resolve([turn(1), turn(5)])).toBe(1);
    expect(collectVisibleMyCreationsForTurn(turn(3, true), 'local', collector)).toEqual([]);
  });
});

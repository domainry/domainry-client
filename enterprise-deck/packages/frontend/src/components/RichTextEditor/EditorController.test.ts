import type {
  KnowledgeScopeReference,
  KnowledgeSelectionReference,
  UserMessageBody,
} from '@verdent/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getImageFilesFromPaths: vi.fn<
    (projectId: number, paths: string[]) => Promise<Array<{ buffer: unknown }>>
  >(),
  warn: vi.fn(),
  compressImage: vi.fn(),
}));

vi.mock('../../services/IPCService', () => ({
  ipcEvent: {
    on: vi.fn(() => vi.fn()),
  },
  ipcService: {
    sessions: {
      getImageFilesFromPaths: mocks.getImageFilesFromPaths,
    },
  },
}));

vi.mock('../../models/AppController', () => ({
  appController: {
    activeProject: undefined,
    projectByIdMap: new Map(),
  },
}));

vi.mock('../Toast', () => ({
  toastController: {
    warn: mocks.warn,
  },
}));

vi.mock('../../utils/imageCompression', () => ({
  compressImage: mocks.compressImage,
}));

vi.mock('../../services/ServiceBridge', () => ({
  isWebMode: () => false,
}));

import { EditorController } from './EditorController';

function createController() {
  return new EditorController({
    readonly: false,
    projectId: 42,
    extensions: {
      slashCommand: false,
      mention: false,
    },
  });
}

function textMessage(text: string): UserMessageBody {
  return {
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text }],
      },
    ],
    thinkLevel: 0,
  };
}

const knowledgeReference: KnowledgeSelectionReference = {
  version: 1,
  libraryId: `klib_${'a'.repeat(32)}`,
  libraryKind: 'shared',
  pageId: `kpage_${'b'.repeat(32)}`,
  title: 'Launch plan',
  contentType: 'document',
  source: 'draft',
  pageRevision: 3,
  draftRevision: 7,
  contentSha256: 'c'.repeat(64),
  anchor: { kind: 'document_blocks', blockIds: ['block-1'] },
  quote: 'Selected launch criteria',
  deepLink: 'https://knowledge.example.test/?page=one&block=block-1',
};

const knowledgeScopeReference: KnowledgeScopeReference = {
  version: 1,
  sourceId: 'feishu-main',
  spaceId: 'space-1',
  nodeId: 'folder-1',
  scope: 'subtree',
  pathKey: '/feishu/feishu-main/space-1/folder-1',
  pathHash: `sha256:${'d'.repeat(64)}`,
  breadcrumb: ['研发', '发布'],
};

function readBlobAsText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(String(reader.result)));
    reader.addEventListener('error', () => reject(reader.error));
    reader.readAsText(blob);
  });
}

describe('EditorController.restoreFromUserMessage', () => {
  const controllers: EditorController[] = [];

  afterEach(() => {
    for (const controller of controllers) {
      controller.destroy();
    }
    controllers.length = 0;
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('clears existing attached images when restoring a message without images', async () => {
    const controller = createController();
    controllers.push(controller);
    controller.imageAttachmentController.setImages([
      {
        id: 'old-image',
        name: 'old.png',
        urlPath: '/tmp/old.png',
        file: undefined,
        size: 12,
        type: 'image/png',
      },
    ]);

    await controller.restoreFromUserMessage(textMessage('rollback target'), 42);

    expect(controller.imageAttachmentController.getAttachedImages()).toEqual([]);
    expect(mocks.getImageFilesFromPaths).not.toHaveBeenCalled();
  });

  it('restores URLs as confirmed composer links', () => {
    const controller = createController();
    controllers.push(controller);
    const url = 'https://example.com/restored';

    controller.setUserMessage(textMessage(url).content);

    expect(controller.editor.view.dom.querySelector('.message-link-globe')).not.toBeNull();
    expect(
      controller.editor.view.dom
        .querySelector<HTMLAnchorElement>('.message-link')
        ?.hasAttribute('title'),
    ).toBe(false);
    expect(
      controller.editor.view.dom
        .querySelector<HTMLAnchorElement>('.message-link')
        ?.getAttribute('aria-description'),
    ).toMatch(/^Hold (⌘|Ctrl) and click to open link$/);
    expect(controller.editor.state.doc.textContent).toBe(url);
  });

  it('routes message link activation through the injected opener', () => {
    const url = 'https://example.com/project-link';
    const onOpenMessageLink = vi.fn();
    const controller = new EditorController({
      readonly: true,
      projectId: 42,
      useMessage: textMessage(url),
      onOpenMessageLink,
      extensions: {
        slashCommand: false,
        mention: false,
      },
    });
    controllers.push(controller);

    const link = controller.editor.view.dom.querySelector('.message-link');
    expect(link?.getAttribute('title')).toBe(url);
    link?.dispatchEvent(
      new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        button: 0,
      }),
    );

    expect(onOpenMessageLink).toHaveBeenCalledWith(url);
  });

  it('keeps internal link confirmation markup out of the clipboard', async () => {
    const controller = createController();
    controllers.push(controller);
    const url = 'https://example.com/restored';
    const clipboardWrite = vi.fn();

    class ClipboardItemMock {
      constructor(readonly data: Record<string, Blob>) {}
    }

    vi.stubGlobal('ClipboardItem', ClipboardItemMock);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { write: clipboardWrite },
    });
    try {
      controller.setUserMessage(textMessage(url).content);
      expect(controller.editor.getHTML()).toContain('data-message-link-confirmed');

      controller.editor.commands.selectAll();
      const nativeClipboard = controller.editor.view.serializeForClipboard(
        controller.editor.state.selection.content(),
      );
      expect(nativeClipboard.dom.innerHTML).not.toContain(
        'data-message-link-confirmed',
      );
      expect(nativeClipboard.text).toBe(url);

      await controller.copyToClipboard();

      const clipboardItem = clipboardWrite.mock.calls[0]?.[0]?.[0] as
        | ClipboardItemMock
        | undefined;
      expect(clipboardItem).toBeDefined();
      if (!clipboardItem) throw new Error('Expected clipboard item');

      const html = await readBlobAsText(clipboardItem.data['text/html']);
      const plainText = await readBlobAsText(clipboardItem.data['text/plain']);
      expect(html).toBe(`<p>${url}</p>`);
      expect(html).not.toContain('data-message-link-confirmed');
      expect(plainText).toBe(url);
    } finally {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it('serializes a filled inline placeholder as plain text', () => {
    const controller = createController();
    controllers.push(controller);

    controller.editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'My manager named ' },
            {
              type: 'inlinePlaceholder',
              attrs: { placeholder: 'Name', value: 'Scout' },
            },
          ],
        },
      ],
    });

    expect(controller.editor.getText()).toBe('My manager named Scout');
    expect(controller.getUserMessageContent()).toEqual([
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'My manager named ' },
          { type: 'text', text: 'Scout' },
        ],
      },
    ]);
  });

  it('does not serialize an empty inline placeholder as message text', () => {
    const controller = createController();
    controllers.push(controller);

    controller.editor.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'inlinePlaceholder',
              attrs: { placeholder: 'Name', value: '' },
            },
          ],
        },
      ],
    });

    expect(controller.editor.getText()).toBe('');
    expect(controller.getUserMessageContent()).toEqual([
      {
        type: 'paragraph',
        content: [],
      },
    ]);
  });

  it('inserts an editable inline placeholder atom', () => {
    const controller = createController();
    controllers.push(controller);

    expect(controller.insertInlinePlaceholder('[Name]', '', true)).toBe(true);

    expect(controller.editor.getJSON()).toMatchObject({
      content: [
        {
          content: [
            {
              type: 'inlinePlaceholder',
              attrs: { placeholder: '[Name]', value: '', autoFocus: true },
            },
          ],
        },
      ],
    });
  });

  it('keeps a display label structured while excluding it from plain text', () => {
    const controller = createController();
    controllers.push(controller);

    expect(
      controller.insertDisplayLabel('build-product', 'Build a product', 'personalization'),
    ).toBe(true);

    expect(controller.editor.getText()).toBe(' ');
    expect(controller.getUserMessageContent()).toEqual([
      {
        type: 'paragraph',
        content: [
          {
            type: 'display_label',
            id: 'build-product',
            label: 'Build a product',
            icon: 'personalization',
          },
          {
            type: 'text',
            text: ' ',
          },
        ],
      },
    ]);
  });

  it('replaces existing content when setting a display label', () => {
    const controller = createController();
    controllers.push(controller);
    controller.editor.commands.setContent('Existing draft');

    expect(
      controller.setDisplayLabel('build-product', 'Build a product', 'personalization'),
    ).toBe(true);

    expect(controller.editor.getJSON()).toMatchObject({
      content: [
        {
          content: [
            {
              type: 'displayLabel',
              attrs: {
                id: 'build-product',
                label: 'Build a product',
                icon: 'personalization',
              },
            },
            {
              type: 'text',
              text: ' ',
            },
          ],
        },
      ],
    });
  });

  it('notifies display label removal for editor-driven deletion', () => {
    const controller = createController();
    controllers.push(controller);
    const onRemove = vi.fn();
    controller.addDisplayLabelRemoveHandler(onRemove);
    controller.setDisplayLabel('create-app', 'Create App', 'coder');

    controller.editor.commands.deleteRange({ from: 1, to: 3 });

    expect(onRemove).toHaveBeenCalledOnce();
    expect(onRemove).toHaveBeenCalledWith('create-app');
  });

  it('keeps the display label when setting the same action again', () => {
    const controller = createController();
    controllers.push(controller);
    controller.setDisplayLabel('build-product', 'Build a product', 'personalization');
    controller.editor.commands.insertContent('Draft text');
    const updateSnapshots: unknown[] = [];
    controller.editor.on('update', ({ editor }) => {
      updateSnapshots.push(editor.getJSON());
    });

    expect(
      controller.setDisplayLabel('build-product', 'Build a product', 'personalization'),
    ).toBe(true);

    expect(updateSnapshots).toHaveLength(1);
    expect(controller.editor.getJSON()).toMatchObject({
      content: [
        {
          content: [
            {
              type: 'displayLabel',
              attrs: {
                id: 'build-product',
                label: 'Build a product',
                icon: 'personalization',
              },
            },
            {
              type: 'text',
              text: ' ',
            },
          ],
        },
      ],
    });
  });

  it('replaces the whole draft with a display label and selected prompt', () => {
    const controller = createController();
    controllers.push(controller);
    controller.editor.commands.setContent('Existing draft');

    expect(
      controller.setDisplayLabel(
        'build-product',
        'Build a product',
        'personalization',
        [{ type: 'text', text: 'Build an appointment management SaaS.' }],
        '',
        'Use the product-building workflow.',
      ),
    ).toBe(true);

    expect(controller.getUserMessageContent()).toEqual([
      {
        type: 'paragraph',
        content: [
          {
            type: 'display_label',
            id: 'build-product',
            label: 'Build a product',
            icon: 'personalization',
            message: 'Use the product-building workflow.',
          },
          {
            type: 'text',
            text: ' Build an appointment management SaaS.',
          },
        ],
      },
    ]);
    expect(controller.editor.state.selection.from).toBe(1);

    expect(
      controller.setDisplayLabel(
        'build-product',
        'Build a product',
        'personalization',
        [{ type: 'text', text: 'Build a different, much longer product description.' }],
        '',
        'Use the product-building workflow.',
      ),
    ).toBe(true);
    expect(controller.editor.state.selection.from).toBe(1);
  });

  it('places the cursor at the end for a top-level quick action', () => {
    const controller = createController();
    controllers.push(controller);

    expect(
      controller.setDisplayLabel(
        'build-product',
        'Build a product',
        'personalization',
        [],
        '',
        '',
        'end',
      ),
    ).toBe(true);

    const { $from } = controller.editor.state.selection;
    expect($from.parentOffset).toBe($from.parent.content.size);
  });

  it('accepts mixed inline nodes after the display label', () => {
    const controller = createController();
    controllers.push(controller);

    expect(
      controller.setDisplayLabel('build-product', 'Build a product', 'personalization', [
        { type: 'text', text: 'Create an app named ' },
        {
          type: 'inlinePlaceholder',
          attrs: { placeholder: '[Name]', value: 'Scout' },
        },
      ]),
    ).toBe(true);

    expect(controller.getUserMessageContent()).toEqual([
      {
        type: 'paragraph',
        content: [
          {
            type: 'display_label',
            id: 'build-product',
            label: 'Build a product',
            icon: 'personalization',
          },
          { type: 'text', text: ' Create an app named ' },
          { type: 'text', text: 'Scout' },
        ],
      },
    ]);
  });

  it('restores and reserializes a persisted Knowledge mention without losing its snapshot', () => {
    const message: UserMessageBody = {
      thinkLevel: 0,
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'mention',
              subtype: 'knowledge',
              name: knowledgeReference.title,
              reference: knowledgeReference,
            },
          ],
        },
      ],
    };
    const controller = new EditorController({
      readonly: true,
      useMessage: message,
      extensions: {
        slashCommand: false,
        mention: {
          enable: true,
          context: { getWorkingDir: () => '', getProjectId: () => undefined },
        },
      },
    });
    controllers.push(controller);

    expect(controller.editor.getJSON()).toMatchObject({
      content: [
        {
          content: [
            {
              type: 'mention',
              attrs: {
                type: 'knowledge',
                title: 'Launch plan',
              },
            },
          ],
        },
      ],
    });
    expect(controller.getUserMessageContent()).toEqual(message.content);
    expect(controller.editor.getHTML()).toContain('data-knowledgereference');
    expect(controller.editor.getHTML()).toContain('Selected launch criteria');
  });

  it('round-trips a Knowledge retrieval scope independently from a block selection', () => {
    const message: UserMessageBody = {
      thinkLevel: 0,
      content: [{
        type: 'paragraph',
        content: [{
          type: 'mention',
          subtype: 'knowledge_scope',
          name: '发布',
          reference: knowledgeScopeReference,
        }],
      }],
    };
    const controller = new EditorController({
      readonly: true,
      useMessage: message,
      extensions: {
        slashCommand: false,
        mention: {
          enable: true,
          context: { getWorkingDir: () => '', getProjectId: () => undefined },
        },
      },
    });
    controllers.push(controller);

    expect(controller.getUserMessageContent()).toEqual(message.content);
    expect(controller.editor.getJSON()).toMatchObject({
      content: [{ content: [{ type: 'mention', attrs: { type: 'knowledge_scope' } }] }],
    });
  });
});

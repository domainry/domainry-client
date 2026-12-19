import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../services/IPCService', () => ({
  ipcEvent: {
    on: vi.fn(() => vi.fn()),
  },
  ipcService: {
    sessions: {
      getImageFilesFromPaths: vi.fn(),
    },
  },
}));

vi.mock('../../../models/AppController', () => ({
  appController: {
    activeProject: undefined,
    projectByIdMap: new Map(),
  },
}));

vi.mock('../../Toast', () => ({
  toastController: {
    warn: vi.fn(),
  },
}));

vi.mock('../../../utils/imageCompression', () => ({
  compressImage: vi.fn(),
}));

vi.mock('../../../services/ServiceBridge', () => ({
  isWebMode: () => false,
}));

import { EditorController } from '../EditorController';
import { insertStructuredContent } from './ImageAttachmentExtension';
import {
  setImageClipboardBuffer,
  wrapHtmlWithImageToken,
} from './imageClipboardBuffer';

function createEditor() {
  const controller = new EditorController({
    readonly: false,
    projectId: 42,
    extensions: {
      slashCommand: false,
      mention: false,
    },
  });
  return controller;
}

function dispatchPaste(
  controller: EditorController,
  input: { html: string; plain: string },
): Event {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', {
    value: {
      items: [],
      types: ['text/html', 'text/plain'],
      getData: (type: string) => {
        if (type === 'text/html') return input.html;
        if (type === 'text/plain') return input.plain;
        return '';
      },
    },
  });
  controller.editor.view.dom.dispatchEvent(event);
  return event;
}

describe('insertStructuredContent', () => {
  const controllers: EditorController[] = [];

  afterEach(() => {
    for (const controller of controllers) {
      controller.destroy();
    }
    controllers.length = 0;
    vi.clearAllMocks();
  });

  function typeAtEnd(controller: EditorController, text: string) {
    const { editor } = controller;
    editor.commands.setContent({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
    });
    editor.commands.focus('end');
  }

  it('preserves existing text when clipboard html only wraps an empty block', () => {
    const controller = createEditor();
    controllers.push(controller);
    typeAtEnd(controller, 'Hello');

    // A native image paste from some sources carries text/html that contains
    // only an <img> (stripped by the schema) inside a block wrapper. The parsed
    // slice has a block child but no usable inline content.
    const handled = insertStructuredContent(
      controller.editor.view,
      '<meta charset="utf-8"><p><img src="https://example.com/a.png"></p>',
      '',
    );

    expect(handled).toBe(false);
    expect(controller.editor.getText()).toBe('Hello');
  });

  it('preserves existing text when clipboard carries only a stripped image', () => {
    const controller = createEditor();
    controllers.push(controller);
    typeAtEnd(controller, 'Hello');

    const handled = insertStructuredContent(
      controller.editor.view,
      '<meta charset="utf-8"><img src="https://example.com/a.png">',
      '',
    );

    expect(handled).toBe(false);
    expect(controller.editor.getText()).toBe('Hello');
  });

  it('appends inline text from clipboard html at the cursor', () => {
    const controller = createEditor();
    controllers.push(controller);
    typeAtEnd(controller, 'Hello ');

    const handled = insertStructuredContent(controller.editor.view, '<p>World</p>', 'World');

    expect(handled).toBe(true);
    expect(controller.editor.getText()).toBe('Hello World');
  });

  it('keeps the original suffix in the final block when pasting multiple blocks mid-paragraph', () => {
    const controller = createEditor();
    controllers.push(controller);
    typeAtEnd(controller, 'foobar');
    controller.editor.commands.setTextSelection(4);

    const handled = insertStructuredContent(
      controller.editor.view,
      '<p>A</p><p>B</p>',
      'A\nB',
    );

    expect(handled).toBe(true);
    expect(controller.editor.state.doc.childCount).toBe(2);
    expect(controller.editor.state.doc.child(0).textContent).toBe('fooA');
    expect(controller.editor.state.doc.child(1).textContent).toBe('Bbar');
  });

  it('replaces a selection while preserving both sides of a multi-block paste', () => {
    const controller = createEditor();
    controllers.push(controller);
    typeAtEnd(controller, 'fooXXbar');
    controller.editor.commands.setTextSelection({ from: 4, to: 6 });

    const handled = insertStructuredContent(
      controller.editor.view,
      '<p>A</p><p>B</p>',
      'A\nB',
    );

    expect(handled).toBe(true);
    expect(controller.editor.state.doc.childCount).toBe(2);
    expect(controller.editor.state.doc.child(0).textContent).toBe('fooA');
    expect(controller.editor.state.doc.child(1).textContent).toBe('Bbar');
  });

  it('confirms only pasted URLs when a multi-block paste splits an existing URL paragraph', () => {
    const controller = createEditor();
    controllers.push(controller);
    const existingUrl = 'https://existing.test/path';
    const pastedUrl = 'https://pasted.test/path';
    typeAtEnd(controller, `foo${existingUrl}`);
    controller.editor.commands.setTextSelection(4);

    const handled = insertStructuredContent(
      controller.editor.view,
      `<p>A ${pastedUrl}</p><p>B</p>`,
      `A ${pastedUrl}\nB`,
    );

    expect(handled).toBe(true);
    expect(controller.editor.state.doc.childCount).toBe(2);
    expect(controller.editor.state.doc.child(0).textContent).toBe(`fooA ${pastedUrl}`);
    expect(controller.editor.state.doc.child(1).textContent).toBe(`B${existingUrl}`);
    const globes = controller.editor.view.dom.querySelectorAll<HTMLElement>(
      '.message-link-globe',
    );
    expect(globes).toHaveLength(1);
    expect(globes[0].dataset.messageUrl).toBe(pastedUrl);
  });

  it('falls back to plain text when html has no usable content', () => {
    const controller = createEditor();
    controllers.push(controller);
    typeAtEnd(controller, 'Hello ');

    const handled = insertStructuredContent(controller.editor.view, '<img src="data:x">', 'World');

    expect(handled).toBe(true);
    expect(controller.editor.getText()).toBe('Hello World');
  });

  it('restores an image-token paste and confirms its accompanying URL', () => {
    const onImagesSelected = vi.fn();
    const controller = new EditorController({
      readonly: false,
      projectId: 42,
      imageAttachmentHandler: onImagesSelected,
      extensions: {
        slashCommand: false,
        mention: false,
      },
    });
    controllers.push(controller);
    const url = 'https://example.com/copied-with-image';
    const image = new File(['image'], 'example.png', { type: 'image/png' });
    const token = setImageClipboardBuffer([image]);

    const event = dispatchPaste(controller, {
      html: wrapHtmlWithImageToken(`<p>${url}</p>`, token),
      plain: url,
    });

    expect(event.defaultPrevented).toBe(true);
    expect(onImagesSelected).toHaveBeenCalledWith([image]);
    expect(controller.editor.state.doc.textContent).toBe(url);
    expect(controller.editor.view.dom.querySelector('.message-link-globe')).not.toBeNull();
    expect(controller.editor.getHTML()).toContain('data-message-link-confirmed="paste"');
  });

  it('extracts a data image and confirms the URL remaining in its HTML', () => {
    const onImagesSelected = vi.fn();
    const controller = new EditorController({
      readonly: false,
      projectId: 42,
      imageAttachmentHandler: onImagesSelected,
      extensions: {
        slashCommand: false,
        mention: false,
      },
    });
    controllers.push(controller);
    typeAtEnd(controller, 'Before ');
    const firstUrl = 'https://example.com/with-data-image';
    const secondUrl = 'https://example.com/second-paragraph';

    const event = dispatchPaste(controller, {
      html: `<p><img src="data:image/png;base64,aW1hZ2U=">${firstUrl} caption</p><p>${secondUrl} details</p>`,
      plain: `${firstUrl} caption\n${secondUrl} details`,
    });

    expect(event.defaultPrevented).toBe(true);
    expect(onImagesSelected).toHaveBeenCalledWith([
      expect.objectContaining({ name: 'pasted-image-1.png', type: 'image/png' }),
    ]);
    expect(controller.editor.state.doc.childCount).toBe(2);
    expect(controller.editor.state.doc.child(0).textContent).toBe(
      `Before ${firstUrl} caption`,
    );
    expect(controller.editor.state.doc.child(1).textContent).toBe(`${secondUrl} details`);
    expect(controller.editor.view.dom.querySelectorAll('.message-link-globe')).toHaveLength(2);
    expect(controller.editor.getHTML()).toContain('data-message-link-confirmed="paste"');
  });

  it('drops a remote image and confirms the URL remaining in its HTML', () => {
    const controller = createEditor();
    controllers.push(controller);
    const firstUrl = 'https://example.com/with-remote-image';
    const secondUrl = 'https://example.com/remote-second-paragraph';

    const event = dispatchPaste(controller, {
      html: `<p><img src="https://images.example.com/preview.png">${firstUrl} caption</p><p>${secondUrl} details</p>`,
      plain: `${firstUrl} caption\n${secondUrl} details`,
    });

    expect(event.defaultPrevented).toBe(true);
    expect(controller.editor.state.doc.childCount).toBe(2);
    expect(controller.editor.state.doc.child(0).textContent).toBe(`${firstUrl} caption`);
    expect(controller.editor.state.doc.child(1).textContent).toBe(`${secondUrl} details`);
    expect(controller.editor.view.dom.querySelector('img')).toBeNull();
    expect(controller.editor.view.dom.querySelectorAll('.message-link-globe')).toHaveLength(2);
    expect(controller.editor.getHTML()).toContain('data-message-link-confirmed="paste"');
  });

  it('removes pasted rich media while confirming the remaining URL', () => {
    const controller = createEditor();
    controllers.push(controller);
    const url = 'https://example.com/without-media';

    const event = dispatchPaste(controller, {
      html: `<p>${url}</p><iframe src="https://media.example.com"></iframe>`,
      plain: url,
    });

    expect(event.defaultPrevented).toBe(true);
    expect(controller.editor.state.doc.textContent).toBe(url);
    expect(controller.editor.view.dom.querySelector('iframe')).toBeNull();
    expect(controller.editor.view.dom.querySelector('.message-link-globe')).not.toBeNull();
    expect(controller.editor.getHTML()).toContain('data-message-link-confirmed="paste"');
  });
});

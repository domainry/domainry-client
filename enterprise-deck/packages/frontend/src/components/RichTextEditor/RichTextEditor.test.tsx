import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EditorController } from './EditorController';
import { RichTextEditor } from './RichTextEditor';

vi.mock('@lingui/react', () => ({
  useLingui: () => ({ i18n: { locale: 'en' } }),
}));

vi.mock('@tiptap/react', () => ({
  EditorContent: () => <div data-editor-content-wrapper />,
}));

vi.mock('./ImageAttachment/ImageAttachmentView', () => ({
  ImageAttachmentView: () => null,
}));

describe('RichTextEditor test id contract', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('puts the test id on the contenteditable ProseMirror node and cleans it up', () => {
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    const controller = {
      editor: {
        isDestroyed: false,
        on: vi.fn(),
        off: vi.fn(),
        state: {
          doc: { childCount: 0 },
        },
        view: {
          dom: editable,
          dispatch: vi.fn(),
          state: {},
        },
      },
      imageAttachmentController: { attachedImages: [] },
    } as unknown as EditorController;

    act(() => {
      root.render(<RichTextEditor controller={controller} testId='chat-composer-contract-input' />);
    });

    expect(editable.getAttribute('data-testid')).toBe('chat-composer-contract-input');
    expect(editable.getAttribute('contenteditable')).toBe('true');

    act(() => {
      root.render(<RichTextEditor controller={controller} />);
    });
    expect(editable.hasAttribute('data-testid')).toBe(false);
  });
});

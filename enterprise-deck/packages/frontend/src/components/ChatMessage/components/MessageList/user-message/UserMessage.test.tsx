import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UserMessage } from './UserMessage';

vi.mock('@tiptap/react', () => ({
  EditorContent: () => <div data-testid='message-text' />,
}));

vi.mock('../../../../RichTextEditor', () => ({
  EditorController: class EditorController {},
  ImageAttachmentView: ({ className }: { className?: string }) => (
    <div className={className} data-testid='message-images' />
  ),
}));

vi.mock('../assistant-message/AssistantAvatar', () => ({
  AssistantAvatar: ({ name }: { name?: ReactNode }) => <div>{name}</div>,
}));

function createController({ isEmpty = false, imageCount = 1 } = {}) {
  return {
    editor: { isEmpty },
    imageAttachmentController: {
      attachedImages: Array.from({ length: imageCount }, (_, index) => ({ id: `image-${index}` })),
    },
  };
}

describe('UserMessage image layout', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('renders images before and outside the text bubble', async () => {
    await act(async () => {
      root.render(<UserMessage controller={createController() as never} />);
    });

    const images = container.querySelector('[data-testid="message-images"]');
    const bubble = container.querySelector('.user-message-bubble');

    expect(images).not.toBeNull();
    expect(bubble).not.toBeNull();
    expect(bubble?.contains(images as Node)).toBe(false);
    expect(
      (images as Node).compareDocumentPosition(bubble as Node) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(images?.parentElement?.classList.contains('items-end')).toBe(true);
    expect(images?.parentElement?.classList.contains('gap-2')).toBe(true);
  });

  it('does not add an empty text bubble for an image-only message', async () => {
    await act(async () => {
      root.render(<UserMessage controller={createController({ isEmpty: true }) as never} />);
    });

    expect(container.querySelector('[data-testid="message-images"]')).not.toBeNull();
    expect(container.querySelector('.user-message-bubble')).toBeNull();
  });

  it('selects the queued link presentation explicitly', async () => {
    await act(async () => {
      root.render(
        <UserMessage
          controller={createController({ imageCount: 0 }) as never}
          className='message-link-presentation-queued'
        />,
      );
    });

    expect(
      container
        .querySelector('.user-message-bubble')
        ?.classList.contains('message-link-presentation-queued'),
    ).toBe(true);
  });

});

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  openLink: vi.fn(),
  sortableKeyDown: vi.fn(),
  sortablePointerDown: vi.fn(),
}));

vi.mock('@dnd-kit/sortable', () => ({
  useSortable: () => ({
    attributes: {},
    listeners: {
      onKeyDown: mocks.sortableKeyDown,
      onPointerDown: mocks.sortablePointerDown,
    },
    setNodeRef: vi.fn(),
    transform: null,
    transition: undefined,
    isDragging: false,
  }),
}));

vi.mock('@dnd-kit/utilities', () => ({
  CSS: { Transform: { toString: () => undefined } },
}));

vi.mock('@lingui/react', () => ({ useLingui: vi.fn() }));

vi.mock('@tiptap/react', () => ({
  EditorContent: () => (
    <div>
      <a
        data-message-url='https://example.com'
        href='https://example.com'
        onClick={event => {
          event.preventDefault();
          mocks.openLink();
        }}
      >
        Link
      </a>
      <span data-message-url='https://example.com'>
        <svg data-testid='link-icon' />
      </span>
      <span data-testid='plain-text'>Plain text</span>
    </div>
  ),
}));

vi.mock('@verdent/design/icons', () => ({
  CornerDownRightIcon: () => <span />,
  DeleteIcon: () => <span />,
  EditPlanWindowIcon: () => <span />,
  LoadingIcon: () => <span />,
  TasksIcon: () => <span />,
}));

vi.mock('@verdent/design/v2', () => ({
  Button: ({ children }: { children?: React.ReactNode }) => <button>{children}</button>,
  IconButton: () => <button />,
}));

vi.mock('../../RichTextEditor', () => ({
  EditorController: class EditorController {},
}));

vi.mock('../../RichTextEditor/useOwnedEditorController', () => ({
  useOwnedEditorController: () => ({ editor: {} }),
}));

import { QueueItem } from './QueueItem';

describe('QueueItem link interaction', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.clearAllMocks();
  });

  it('keeps link pointerdown events away from the sortable row', async () => {
    await act(async () => {
      root.render(
        <QueueItem
          testIdPrefix='queue'
          item={{ id: 'item-1', status: 'pending', message: { content: [] } } as never}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onOpenMessageLink={vi.fn()}
        />,
      );
    });

    container
      .querySelector('[data-message-url]')
      ?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    container
      .querySelector('[data-testid="link-icon"]')
      ?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(mocks.sortablePointerDown).not.toHaveBeenCalled();

    container
      .querySelector('[data-testid="plain-text"]')
      ?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(mocks.sortablePointerDown).toHaveBeenCalledOnce();
  });

  it('keeps link keyboard activation away from the sortable row', async () => {
    await act(async () => {
      root.render(
        <QueueItem
          testIdPrefix='queue'
          item={{ id: 'item-1', status: 'pending', message: { content: [] } } as never}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onOpenMessageLink={vi.fn()}
        />,
      );
    });

    const link = container.querySelector('[data-message-url]');
    const enter = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      code: 'Enter',
      key: 'Enter',
    });
    link?.dispatchEvent(enter);
    link?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    expect(enter.defaultPrevented).toBe(false);
    expect(mocks.sortableKeyDown).not.toHaveBeenCalled();
    expect(mocks.openLink).toHaveBeenCalledOnce();

    link?.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        cancelable: true,
        code: 'Space',
        key: ' ',
      }),
    );
    expect(mocks.sortableKeyDown).not.toHaveBeenCalled();

    container
      .querySelector('[data-testid="plain-text"]')
      ?.dispatchEvent(
        new KeyboardEvent('keydown', {
          bubbles: true,
          code: 'Space',
          key: ' ',
        }),
      );
    expect(mocks.sortableKeyDown).toHaveBeenCalledOnce();
  });
});

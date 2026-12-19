import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FeedConversationSearchBar } from './FeedConversationSearchBar';

describe('FeedConversationSearchBar', () => {
  let container: HTMLDivElement;
  let root: Root;
  const baseProps = {
    open: true,
    query: 'hello',
    resultLabel: '1 / 2',
    highlightedOccurrence: null,
    occurrenceCount: 2,
    onQueryChange: vi.fn(),
    onClose: vi.fn(),
    onMoveSelection: vi.fn(),
  };

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    baseProps.onQueryChange.mockReset();
    baseProps.onClose.mockReset();
    baseProps.onMoveSelection.mockReset();
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('renders current query and delegates input changes', async () => {
    await act(async () => {
      root.render(<FeedConversationSearchBar {...baseProps} />);
    });

    const input = container.querySelector('input');
    if (!input) throw new Error('expected search input');
    expect(input.value).toBe('hello');

    await act(async () => {
      const valueSetter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )?.set;
      valueSetter?.call(input, 'world');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    expect(baseProps.onQueryChange).toHaveBeenCalledWith('world');
  });

  it('delegates close and result navigation interactions', async () => {
    await act(async () => {
      root.render(<FeedConversationSearchBar {...baseProps} />);
    });

    const input = container.querySelector('input');
    if (!input) throw new Error('expected search input');

    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });

    expect(baseProps.onMoveSelection).toHaveBeenCalledWith(1, 'down_button');
    expect(baseProps.onClose).toHaveBeenCalledTimes(1);

    const buttons = Array.from(container.querySelectorAll('button'));
    await act(async () => {
      buttons[1].click();
      buttons[2].click();
    });

    expect(baseProps.onMoveSelection).toHaveBeenCalledWith(-1, 'up_button');
    expect(baseProps.onMoveSelection).toHaveBeenCalledWith(1, 'down_button');
  });

  it('disables result navigation when there are no occurrences', async () => {
    await act(async () => {
      root.render(
        <FeedConversationSearchBar {...baseProps} resultLabel='No results' occurrenceCount={0} />,
      );
    });

    const buttons = Array.from(container.querySelectorAll('button')) as HTMLButtonElement[];
    expect(buttons[1].disabled).toBe(true);
    expect(buttons[2].disabled).toBe(true);
  });
});

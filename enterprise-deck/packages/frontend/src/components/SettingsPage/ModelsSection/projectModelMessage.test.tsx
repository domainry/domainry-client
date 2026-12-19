import { Message, MessageProvider } from '@verdent/design/v2';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('project model message replacement', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root.render(<MessageProvider />));
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
  });

  it('fades the active keyed message before showing only the latest replacement', async () => {
    act(() => {
      Message.success('First model', undefined, 'project-model-added-test');
    });
    const firstMessage = document.querySelector('[data-testid="message-success"]');

    act(() => {
      Message.success('Second model', undefined, 'project-model-added-test');
      Message.success('Latest model', undefined, 'project-model-added-test');
    });

    expect(document.querySelectorAll('[data-testid="message-success"]')).toHaveLength(1);
    expect(firstMessage?.textContent).toContain('First model');
    expect(firstMessage?.classList.contains('opacity-0')).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    const replacement = document.querySelector('[data-testid="message-success"]');
    expect(document.querySelectorAll('[data-testid="message-success"]')).toHaveLength(1);
    expect(replacement).not.toBe(firstMessage);
    expect(replacement?.textContent).toContain('Latest model');
  });
});

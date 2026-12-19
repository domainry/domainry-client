import { i18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { I18nProvider } from '@lingui/react';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LikeDislikeFeedback } from './LikeDislikeFeedback';

describe('LikeDislikeFeedback', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    i18n.loadAndActivate({ locale: 'en', messages: {} });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  function render(element: React.ReactNode) {
    root.render(<I18nProvider i18n={i18n}>{element}</I18nProvider>);
  }

  it('renders two 20px reaction buttons with a 4px gap', async () => {
    await act(async () => render(<LikeDislikeFeedback />));

    expect(container.querySelector('[role="group"]')?.className).toContain('gap-1');
    expect(container.querySelectorAll('button')).toHaveLength(2);
    expect(container.querySelectorAll('button.size-5')).toHaveLength(2);
  });

  it('uses filled artwork only for the selected reaction', async () => {
    await act(async () => render(<LikeDislikeFeedback value='like' />));

    expect(container.querySelector('[data-reaction="like"] [data-filled="true"]')).not.toBeNull();
    expect(container.querySelector('[data-reaction="dislike"] [data-filled="false"]')).not.toBeNull();
  });

  it('selects a new reaction and clears a repeated selection', async () => {
    const onChange = vi.fn();
    await act(async () => render(<LikeDislikeFeedback onChange={onChange} />));
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-reaction="like"]')?.click(),
    );
    expect(onChange).toHaveBeenLastCalledWith('like');

    await act(async () => render(<LikeDislikeFeedback value='like' onChange={onChange} />));
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-reaction="like"]')?.click(),
    );
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('localizes the default accessibility labels', async () => {
    const like = msg`Like`;
    const dislike = msg`Dislike`;
    i18n.loadAndActivate({
      locale: 'zh-CN',
      messages: {
        [like.id]: '喜欢',
        [dislike.id]: '不喜欢',
      },
    });

    await act(async () => render(<LikeDislikeFeedback />));

    expect(container.querySelector('[data-reaction="like"]')?.getAttribute('aria-label')).toBe(
      '喜欢',
    );
    expect(container.querySelector('[data-reaction="dislike"]')?.getAttribute('aria-label')).toBe(
      '不喜欢',
    );
  });
});

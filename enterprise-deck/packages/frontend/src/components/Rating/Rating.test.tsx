import { i18n } from '@lingui/core';
import { msg, t } from '@lingui/core/macro';
import { I18nProvider, useLingui } from '@lingui/react';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@verdent/design/icons', () => ({
  StarFilledIcon: (props: React.SVGProps<SVGSVGElement>) => (
    <svg data-testid='star-icon' {...props} />
  ),
}));

import { Rating, RatingStars } from './Rating';

describe('Rating', () => {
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

  it('renders the Figma defaults', async () => {
    await act(async () => render(<Rating value={3} />));

    expect(container.textContent).toContain('How did it turn out?');
    expect(container.querySelector('[data-rating]')?.className).not.toContain('border');
    expect(container.querySelectorAll('[data-testid="star-icon"]')).toHaveLength(5);
    expect(container.querySelectorAll('[data-active="true"]')).toHaveLength(3);
    expect(container.querySelectorAll('[data-active="false"]')).toHaveLength(2);
  });

  it('supports a custom label and maximum while clamping the active value', async () => {
    function LocalizedRating() {
      useLingui();
      return <Rating value={8} max={3} label={t`Result quality`} />;
    }

    await act(async () => render(<LocalizedRating />));

    expect(container.textContent).toContain('Result quality');
    expect(container.querySelectorAll('[data-testid="star-icon"]')).toHaveLength(3);
    expect(container.querySelectorAll('[data-active="true"]')).toHaveLength(3);
  });

  it('forwards a custom class name to the responsive root', async () => {
    await act(async () => render(<Rating value={0} className='w-[480px]' />));

    const rating = container.querySelector('[data-rating]');
    expect(rating?.className).toContain('gap-3');
    expect(rating?.className).toContain('w-[480px]');
  });

  it('temporarily lights stars through the hovered value', async () => {
    await act(async () => render(<Rating value={2} onClick={() => undefined} />));

    const fourthStar = container.querySelector<HTMLButtonElement>('[data-rating-value="4"]');
    await act(async () => {
      fourthStar?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });
    expect(container.querySelectorAll('[data-active="true"]')).toHaveLength(4);

    const starGroup = container.querySelector<HTMLElement>('[data-rating-stars]');
    await act(async () => {
      starGroup?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    });
    expect(container.querySelectorAll('[data-active="true"]')).toHaveLength(2);
  });

  it('reports the clicked rating value', async () => {
    const onClick = vi.fn();
    await act(async () => render(<Rating value={2} onClick={onClick} />));

    const fourthStar = container.querySelector<HTMLButtonElement>('[data-rating-value="4"]');
    await act(async () => fourthStar?.click());

    expect(onClick).toHaveBeenCalledOnce();
    expect(onClick).toHaveBeenCalledWith(4);
  });

  it('supports controlled values and disables star changes', async () => {
    const onChange = vi.fn();
    await act(async () => render(<RatingStars value={2} onChange={onChange} />));

    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-rating-value="4"]')?.click(),
    );
    expect(onChange).toHaveBeenCalledWith(4);

    await act(async () =>
      render(<RatingStars value={4} isDisabled onChange={onChange} />),
    );
    expect(container.querySelectorAll('[data-active="true"]')).toHaveLength(4);
    expect(
      Array.from(container.querySelectorAll<HTMLButtonElement>('[data-rating-value]')).every(
        button => button.disabled,
      ),
    ).toBe(true);

    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-rating-value="2"]')?.click(),
    );
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('renders localized defaults and accessibility labels', async () => {
    const prompt = msg`How did it turn out?`;
    const ratingValue = 1;
    const starCount = 5;
    const starLabel = msg`Rate ${ratingValue} out of ${starCount}`;
    i18n.loadAndActivate({
      locale: 'zh-CN',
      messages: {
        [prompt.id]: '效果如何？',
        [starLabel.id]: '在 {starCount} 颗星中选择 {ratingValue} 颗',
      },
    });

    await act(async () => render(<Rating />));

    expect(container.textContent).toContain('效果如何？');
    expect(
      container.querySelector('[data-rating-value="1"]')?.getAttribute('aria-label'),
    ).toBe('在 5 颗星中选择 1 颗');
  });
});

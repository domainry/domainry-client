import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { BrowserFavicon } from './BrowserFavicon';

describe('BrowserFavicon', () => {
  const container = document.createElement('div');

  afterEach(() => {
    container.replaceChildren();
  });

  it('shows the default browser icon when the favicon fails to load', () => {
    const root = createRoot(container);
    act(() => {
      root.render(<BrowserFavicon src='https://example.test/missing.ico' />);
    });

    act(() => {
      container.querySelector('img')?.dispatchEvent(new Event('error'));
    });

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();

    act(() => root.unmount());
  });
});
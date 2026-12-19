import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CircleCloseIcon } from '../../../../design/src/icons/CircleCloseIcon';

describe('CircleCloseIcon', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('renders the updated filled circular background from the latest SVG', () => {
    act(() => {
      root.render(<CircleCloseIcon />);
    });

    const background = container.querySelector('rect');

    expect(background?.getAttribute('x')).toBe('10');
    expect(background?.getAttribute('y')).toBe('6');
    expect(background?.getAttribute('width')).toBe('32');
    expect(background?.getAttribute('height')).toBe('32');
    expect(background?.getAttribute('rx')).toBe('16');
    expect(background?.getAttribute('fill')).toBe('black');
    expect(background?.getAttribute('fill-opacity') ?? background?.getAttribute('fillOpacity')).toBe(
      '0.35',
    );
  });
});

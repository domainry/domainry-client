import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SummaryLabel } from './BashTool.styles';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('BashTool styles', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('renders the Bash status label at 14px', () => {
    act(() => {
      root.render(<SummaryLabel>Bash completed</SummaryLabel>);
    });

    const label = container.querySelector('span');
    expect(label).not.toBeNull();
    expect(window.getComputedStyle(label as HTMLSpanElement).fontSize).toBe('14px');
    expect(window.getComputedStyle(label as HTMLSpanElement).lineHeight).toBe('20px');
  });
});

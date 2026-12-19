import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExpandableWithHeader } from './ExpandableWithHeader';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('@/components/Expandable', () => ({
  Expandable: ({
    isExpanded,
    children,
  }: {
    isExpanded: boolean;
    children: React.ReactNode;
  }) => (isExpanded ? <div>{children}</div> : null),
}));

describe('ExpandableWithHeader disclosure icons', () => {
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

  it('keeps a source icon after the disclosure arrow in every interactive state', () => {
    const Fixture = () => {
      const [expanded, setExpanded] = React.useState(false);
      return (
        <ExpandableWithHeader
          defaultIcon={<span data-testid='default-icon' />}
          iconAfterDisclosure={<span data-testid='source-icon' />}
          renderLabel={() => 'Gmail · Fetch emails'}
          expanded={expanded}
          onExpandChange={setExpanded}
        >
          <div>Details</div>
        </ExpandableWithHeader>
      );
    };

    act(() => {
      root.render(<Fixture />);
    });

    const label = container.querySelector('.label-text');
    const header = label?.parentElement?.parentElement;
    expect(header).not.toBeNull();
    expect(container.querySelector('.lucide-chevron-right')).not.toBeNull();
    expect(container.querySelector('[data-testid="source-icon"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="default-icon"]')).toBeNull();

    act(() => {
      header?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });

    expect(container.querySelector('.lucide-chevron-right')).not.toBeNull();
    expect(container.querySelector('[data-testid="source-icon"]')).not.toBeNull();

    act(() => {
      header?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.querySelector('.lucide-chevron-down')).not.toBeNull();
    expect(container.querySelector('[data-testid="source-icon"]')).not.toBeNull();
  });
});

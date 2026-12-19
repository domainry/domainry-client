import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SolidExpandableWithHeader } from './SolidExpandableWithHeader';

describe('SolidExpandableWithHeader', () => {
  it('centers the header geometry and applies the text-only optical correction', () => {
    const markup = renderToStaticMarkup(
      <SolidExpandableWithHeader
        icon={<span aria-label='tool icon' />}
        iconSize={16}
        label='Clarification'
        isExpanded={false}
        onExpandChange={vi.fn()}
      />,
    );

    expect(markup).toContain('flex min-w-0 flex-1 items-center gap-2');
    expect(markup).toContain(
      'relative top-px min-w-0 truncate text-[12px] font-[500] text-clear-700',
    );
    expect(markup).not.toContain('relative top-px flex min-w-0 flex-1 items-center');
  });
});

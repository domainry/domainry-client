import type { StoreSkillSearchResult } from '@verdent/main/types';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce(
      (result, part, index) =>
        result + part + (index < values.length ? String(values[index]) : ''),
      '',
    ),
}));

vi.mock('@lingui/react', () => ({
  useLingui: () => ({}),
  Trans: ({
    children,
    id,
    message,
  }: {
    children?: React.ReactNode;
    id?: string;
    message?: string;
  }) => <>{children ?? message ?? id ?? ''}</>,
}));
vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@verdent/design/icons', () => ({ ArrowRightIcon: () => <span /> }));
vi.mock('@verdent/design/v2', () => ({
  IconButton: ({ icon }: { icon: React.ReactNode }) => <span>{icon}</span>,
}));
vi.mock('./SkillIcon', () => ({ SkillIcon: () => <span /> }));

import { SkillCategoryOverview } from './SkillCategoryOverview';

const makeSkill = (index: number): StoreSkillSearchResult =>
  ({
    id: `skill-${index}`,
    name: `skill-${index}`,
    displayName: `Skill ${index}`,
    description: '',
    sourcePath: '',
    category: 'Development',
  }) as StoreSkillSearchResult;

describe('SkillCategoryOverview', () => {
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

  it('shows six skills and routes the remaining entry to its category', () => {
    const onViewMore = vi.fn();

    act(() => {
      root.render(
        <SkillCategoryOverview
          groups={[{ category: 'Development', items: Array.from({ length: 8 }, (_, index) => makeSkill(index)) }]}
          getCategoryLabel={category => category}
          renderSkill={skill => <div key={skill.id} data-testid='skill-preview' />}
          onViewMore={onViewMore}
        />,
      );
    });

    expect(container.querySelectorAll('[data-testid="skill-preview"]')).toHaveLength(6);
    const moreButton = container.querySelector<HTMLButtonElement>('button');
    expect(moreButton?.textContent).toContain('Show 2 more Skills');

    act(() => moreButton?.click());
    expect(onViewMore).toHaveBeenCalledWith('Development');
  });
});

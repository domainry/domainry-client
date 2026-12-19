import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray) => strings[0] ?? '',
}));

vi.mock('@lingui/react', () => ({
  useLingui: () => ({ i18n: { _: (descriptor: { message?: string }) => descriptor.message ?? '' } }),
}));

vi.mock('@verdent/design/icons', () => ({ PlusAddIcon: () => <span /> }));

vi.mock('@verdent/design/v2', () => ({
  IconButton: ({ 'data-testid': testId }: { 'data-testid'?: string }) => (
    <button data-testid={testId} type='button'>
      Install
    </button>
  ),
  Popover: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  PopoverContent: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  PopoverTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('lucide-react', () => ({ Loader2: () => <span /> }));

vi.mock('./SkillCard', () => ({
  SkillCard: ({
    customAction,
    testId,
  }: {
    customAction?: React.ReactNode;
    testId?: string;
  }) => <div data-testid={testId}>{customAction}</div>,
}));

import { StoreSkillCard } from './StoreSkillCard';

describe('StoreSkillCard', () => {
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

  it('uses the skill id to make card roots and actions uniquely addressable', () => {
    const onInstall = vi.fn();
    const onView = vi.fn();
    const onInstallAndApply = vi.fn();

    act(() => {
      root.render(
        <>
          <StoreSkillCard
            skill={{ id: 'skill-a', name: 'a', displayName: 'A', description: '' }}
            onInstall={onInstall}
            onInstallAndApply={onInstallAndApply}
            onView={onView}
          />
          <StoreSkillCard
            skill={{ id: 'skill-b', name: 'b', displayName: 'B', description: '' }}
            onInstall={onInstall}
            onInstallAndApply={onInstallAndApply}
            onView={onView}
          />
        </>,
      );
    });

    const testIds = Array.from(
      container.querySelectorAll('[data-testid^="store-skill-card-"]'),
      element => element.getAttribute('data-testid'),
    );
    expect(testIds).toEqual([
      'store-skill-card-skill-a',
      'store-skill-card-skill-a-install-menu',
      'store-skill-card-skill-a-install-and-apply',
      'store-skill-card-skill-a-install-only',
      'store-skill-card-skill-b',
      'store-skill-card-skill-b-install-menu',
      'store-skill-card-skill-b-install-and-apply',
      'store-skill-card-skill-b-install-only',
    ]);
  });
});

import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@lingui/react', () => ({
  Trans: ({ children, message }: { children?: React.ReactNode; message?: string }) => (
    <>{children ?? message}</>
  ),
}));

vi.mock('@verdent/design/icons', () => ({
  ArrowRightIcon: (props: React.SVGProps<SVGSVGElement>) => <svg {...props} />,
  PlusAddIcon: (props: React.SVGProps<SVGSVGElement>) => <svg {...props} />,
  SetUpFloatIcon: (props: React.SVGProps<SVGSVGElement>) => <svg {...props} />,
}));

vi.mock('@verdent/design/v2', () => ({
  Popover: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  PopoverTrigger: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  PopoverContent: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

import { SkillsQuickActions } from './SkillsQuickActions';

describe('SkillsQuickActions', () => {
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

  it('opens its inline add menu without moving focus away from an editor popover', () => {
    const onImport = vi.fn();
    const onMarketplace = vi.fn();
    const onManage = vi.fn();
    act(() => {
      root.render(
        <SkillsQuickActions
          inlineSubmenu
          busy={false}
          onImport={onImport}
          onCreate={vi.fn()}
          onMarketplace={onMarketplace}
          onManage={onManage}
        />,
      );
    });

    const addButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Add Skill'),
    );
    expect(addButton).toBeDefined();

    act(() => {
      addButton?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    });

    const menu = container.querySelector('[role="menu"]');
    expect(menu?.textContent).toContain('Import Skill');
    expect(menu?.textContent).toContain('AI Creation');
    expect(menu?.textContent).toContain('Add from Marketplace');

    const marketplaceButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Add from Marketplace'),
    );
    act(() => marketplaceButton?.click());
    expect(onMarketplace).toHaveBeenCalledTimes(1);

    act(() => {
      addButton?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    });

    const importButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Import Skill'),
    );
    act(() => importButton?.click());
    expect(onImport).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="menu"]')).toBeNull();

    const manageButton = Array.from(container.querySelectorAll('button')).find(button =>
      button.textContent?.includes('Manage Skills'),
    );
    act(() => manageButton?.click());
    expect(onManage).toHaveBeenCalledTimes(1);
  });
});

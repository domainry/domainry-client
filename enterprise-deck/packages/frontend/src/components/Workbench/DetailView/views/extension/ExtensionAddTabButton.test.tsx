import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import * as React from 'react';
import { act, type MouseEvent as ReactMouseEvent, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../../../models/AppController', () => ({
  appController: {
  },
}));

vi.mock('@verdent/design', async importOriginal => {
  const original = await importOriginal<typeof import('@verdent/design')>();
  const PopoverContext = React.createContext({
    isOpen: false,
    onOpenChange: (_open: boolean) => undefined,
  });

  return {
    ...original,
    Popover: ({
      children,
      isOpen,
      onOpenChange,
    }: {
      children: ReactNode;
      isOpen: boolean;
      onOpenChange: (open: boolean) => void;
    }) => React.createElement(PopoverContext.Provider, { value: { isOpen, onOpenChange } }, children),
    PopoverTrigger: ({ children }: { children: ReactNode }) => {
      const context = React.useContext(PopoverContext);
      const child = children as ReactElement<{ onClick?: (event: ReactMouseEvent) => void }>;
      return React.cloneElement(child, {
        onClick: (event: ReactMouseEvent) => {
          child.props.onClick?.(event);
          context.onOpenChange(!context.isOpen);
        },
      });
    },
    PopoverContent: ({ children }: { children: ReactNode }) => {
      const context = React.useContext(PopoverContext);
      return context.isOpen ? React.createElement('div', null, children) : null;
    },
  };
});

vi.mock('@verdent/design/v2', async importOriginal => {
  const original = await importOriginal<typeof import('@verdent/design/v2')>();
  return {
    ...original,
    PopoverContent: ({ children }: { children: ReactNode }) =>
      React.createElement('div', null, children),
  };
});

import { ExtensionAddTabButton } from './ExtensionAddTabButton';
import { NEW_PUBLISHED_HINT } from './extensionShortcutHints';

describe('ExtensionAddTabButton', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('shows and activates the My app shortcut entry for Projects', () => {
    const openDetail = vi.fn();

    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ExtensionAddTabButton
            model={
              {
                activeMainRoute: { kind: 'new-task' },
                sidebarCatalog: 'projects',
                extensionDetailTabs: [],
                openDetail,
              } as never
            }
          />
        </I18nProvider>,
      );
    });

    const trigger = container.querySelector<HTMLButtonElement>('[aria-label="New tab"]');
    act(() => trigger?.click());

    const myAppButton = [...container.querySelectorAll('button')].find(button =>
      button.textContent?.includes('My app'),
    );
    expect(myAppButton?.textContent).toContain(NEW_PUBLISHED_HINT);

    act(() => myAppButton?.click());
    expect(openDetail).toHaveBeenCalledWith('extension-deploy', {});
  });

  it('keeps Files addable while the editor surface is showing a Subagent', () => {
    const openDetail = vi.fn();

    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ExtensionAddTabButton
            model={
              {
                activeMainRoute: { kind: 'new-task' },
                sidebarCatalog: 'projects',
                extensionDetailTabs: [
                  {
                    id: 'extension-editor',
                    kind: 'extension-editor',
                    payload: { editorMode: 'subagent' },
                  },
                ],
                openDetail,
              } as never
            }
          />
        </I18nProvider>,
      );
    });

    const trigger = container.querySelector<HTMLButtonElement>('[aria-label="New tab"]');
    act(() => trigger?.click());

    const filesButton = [...container.querySelectorAll('button')].find(button =>
      button.textContent?.includes('Files'),
    );
    expect(filesButton).toBeDefined();

    act(() => filesButton?.click());
    expect(openDetail).toHaveBeenCalledWith('extension-editor', {
      editorMode: 'files',
    });
  });
});

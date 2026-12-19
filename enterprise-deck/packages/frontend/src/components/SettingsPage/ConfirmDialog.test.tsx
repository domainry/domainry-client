import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@verdent/design/v2', () => ({
  Button: ({
    children,
    variant,
    onPress,
  }: {
    children: React.ReactNode;
    variant?: string;
    onPress?: () => void | Promise<void>;
  }) => (
    <button type='button' data-variant={variant} onClick={() => void onPress?.()}>
      {children}
    </button>
  ),
  Modal: ({
    isOpen,
    header,
    footerContent,
    children,
  }: {
    isOpen: boolean;
    header?: React.ReactNode;
    footerContent?: React.ReactNode;
    children: React.ReactNode;
  }) =>
    isOpen ? (
      <div>
        <div data-testid='modal-header'>{header}</div>
        <div>{children}</div>
        <div data-testid='modal-footer'>{footerContent}</div>
      </div>
    ) : null,
}));

import { ConfirmDialog } from './ConfirmDialog';

describe('ConfirmDialog', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('places Cancel before a destructive Delete action', async () => {
    await act(async () =>
      root.render(
        <ConfirmDialog
          isOpen
          onClose={() => undefined}
          title='Delete Notion?'
          description='After deletion, Verdent will no longer be able to use this integration.'
          confirmLabel='Delete'
          cancelLabel='Cancel'
          onConfirm={() => undefined}
        />,
      ),
    );

    const footer = container.querySelector<HTMLElement>('[data-testid="modal-footer"]');
    const buttons = Array.from(footer?.querySelectorAll('button') ?? []);
    expect(buttons.map(button => button.textContent)).toEqual(['Cancel', 'Delete']);
    expect(buttons[1]?.dataset.variant).toBe('danger');
    expect(container.querySelector('[data-testid="modal-header"]')?.textContent).toBe(
      'Delete Notion?',
    );
  });

  it('closes after confirming when closeOnConfirm is enabled', async () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();

    await act(async () =>
      root.render(
        <ConfirmDialog
          isOpen
          onClose={onClose}
          title='Delete Notion?'
          description='After deletion, Verdent will no longer be able to use this integration.'
          confirmLabel='Delete'
          cancelLabel='Cancel'
          onConfirm={onConfirm}
        />,
      ),
    );

    const confirmButton = Array.from(container.querySelectorAll('button')).find(
      button => button.textContent === 'Delete',
    );
    await act(async () => confirmButton?.click());

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

import type { ByokProviderConfig } from '@verdent/main/types';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiKeySection } from './ApiKeySection';

vi.mock('../../../models/AppController', () => ({ appController: { refreshModelServers: vi.fn() } }));
vi.mock('../../AppViewModel', () => ({ appViewModel: { showErrorToast: vi.fn() } }));

vi.mock('mobx-react-lite', () => ({
  observer: <T,>(component: T) => component,
}));

vi.mock('@lingui/react', () => ({
  useLingui: () => ({}),
}));

vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce(
      (result, part, index) =>
        result + part + (index < values.length ? String(values[index]) : ''),
      '',
    ),
}));

vi.mock('@verdent/design', () => ({
  Card: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  CardBody: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  Tooltip: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@verdent/design/v2', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
  IconButton: () => null,
  Message: { success: vi.fn() },
  Tooltip: ({
    children,
    content,
    isOpen,
  }: {
    children?: React.ReactNode;
    content?: React.ReactNode;
    isOpen?: boolean;
  }) => (
    <>
      {children}
      {isOpen && <span role='tooltip'>{content}</span>}
    </>
  ),
  Switch: ({
    'data-testid': testId,
    isSelected,
    isDisabled,
    onValueChange,
  }: {
    'data-testid'?: string;
    isSelected?: boolean;
    isDisabled?: boolean;
    onValueChange?: (value: boolean) => void;
  }) => (
    <button
      type='button'
      data-testid={testId}
      aria-pressed={isSelected}
      disabled={isDisabled}
      onClick={() => onValueChange?.(!isSelected)}
    />
  ),
}));

vi.mock('./projectModelMessage', () => ({
  showAddedToProjectModelsMessage: vi.fn(),
}));

vi.mock('@verdent/design/icons', () => ({
  EditPencilIcon: () => null,
  TrashIcon: () => null,
  WarnFillingIcon: () => null,
}));

vi.mock('../../../utils/modelIconMapping', () => ({
  getModelIconByModelId: () => () => null,
}));

function createProvider(firstEnabled: boolean, providerEnabled = true): ByokProviderConfig {
  return {
    id: 'provider',
    type: 'openrouter',
    displayName: 'Provider',
    icon: 'openrouter',
    enabled: providerEnabled,
    addedAt: 1,
    models: [
      {
        key: 'first',
        modelId: 'first',
        label: 'First',
        icon: 'default',
        enabled: firstEnabled,
      },
      {
        key: 'second',
        modelId: 'second',
        label: 'Second',
        icon: 'default',
        isBasicAdaptation: true,
        enabled: !firstEnabled,
      },
    ],
  };
}

describe('ApiKeySection', () => {
  let container: HTMLDivElement;
  let root: Root;

  const callbacks = {
    onEdit: vi.fn(),
    onDelete: vi.fn().mockResolvedValue(undefined),
    onDeleteModel: vi.fn().mockResolvedValue(undefined),
    onToggleProvider: vi.fn().mockResolvedValue(undefined),
    onToggleModel: vi.fn().mockResolvedValue(undefined),
  };

  const renderSection = (provider: ByokProviderConfig) => {
    act(() => {
      root.render(<ApiKeySection catalog={[]} providers={[provider]} {...callbacks} />);
    });
  };

  const renderedModelKeys = () =>
    Array.from(container.querySelectorAll('[data-testid^="api-key-section-model-provider-"]')).map(
      item => item.getAttribute('data-testid')?.replace('api-key-section-model-provider-', ''),
    );

  beforeEach(() => {
    Object.values(callbacks).forEach(callback => callback.mockClear());
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('keeps source model ordering when enabled states change', () => {
    renderSection(createProvider(true));
    expect(renderedModelKeys()).toEqual(['first', 'second']);

    renderSection(createProvider(false));
    expect(renderedModelKeys()).toEqual(['first', 'second']);
  });

  it('keeps selected children disabled but leaves unselected children available while off', () => {
    renderSection(createProvider(true, false));

    const firstToggle = container.querySelector<HTMLButtonElement>(
      '[data-testid="api-key-section-model-toggle-provider-first"]',
    );
    const secondToggle = container.querySelector<HTMLButtonElement>(
      '[data-testid="api-key-section-model-toggle-provider-second"]',
    );

    expect(firstToggle?.getAttribute('aria-pressed')).toBe('true');
    expect(secondToggle?.getAttribute('aria-pressed')).toBe('false');
    expect(firstToggle?.disabled).toBe(true);
    expect(secondToggle?.disabled).toBe(false);

    renderSection(createProvider(true, true));

    expect(firstToggle?.getAttribute('aria-pressed')).toBe('true');
    expect(secondToggle?.getAttribute('aria-pressed')).toBe('false');
    expect(firstToggle?.disabled).toBe(false);
    expect(secondToggle?.disabled).toBe(false);
  });

  it('enables the provider before enabling an unselected child while off', async () => {
    renderSection(createProvider(true, false));
    const secondToggle = container.querySelector<HTMLButtonElement>(
      '[data-testid="api-key-section-model-toggle-provider-second"]',
    );

    await act(async () => {
      secondToggle?.click();
    });

    expect(callbacks.onToggleProvider).toHaveBeenCalledWith('provider', true);
    expect(callbacks.onToggleModel).toHaveBeenCalledWith('provider', 'second', true);
    expect(callbacks.onToggleProvider.mock.invocationCallOrder[0]).toBeLessThan(
      callbacks.onToggleModel.mock.invocationCallOrder[0],
    );
  });

  it('does not change the provider switch when a child model is toggled', async () => {
    renderSection(createProvider(true));
    const secondToggle = container.querySelector<HTMLButtonElement>(
      '[data-testid="api-key-section-model-toggle-provider-second"]',
    );

    await act(async () => {
      secondToggle?.click();
    });

    expect(callbacks.onToggleModel).toHaveBeenCalledWith('provider', 'second', true);
    expect(callbacks.onToggleProvider).not.toHaveBeenCalled();
  });

  it('shows the basic adaptation badge and tooltip while hovering its model row', () => {
    renderSection(createProvider(true));
    const row = container.querySelector(
      '[data-testid="api-key-section-model-provider-second"]',
    );

    expect(container.textContent).toContain('Basic adaptation');
    expect(container.querySelector('[role="tooltip"]')).toBeNull();

    act(() => {
      row?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });
    expect(container.querySelector('[role="tooltip"]')?.textContent).toContain(
      'Context window is fixed at 256K',
    );

    act(() => {
      row?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    });
    expect(container.querySelector('[role="tooltip"]')).toBeNull();
  });
});

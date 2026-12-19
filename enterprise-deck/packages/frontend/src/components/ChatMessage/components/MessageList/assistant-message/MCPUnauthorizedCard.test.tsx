import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getMCPAuthState: vi.fn(() => null),
  getPluginIcon: vi.fn(() => ''),
  isAuthenticating: vi.fn(() => false),
  startAuth: vi.fn(() => Promise.resolve()),
}));

vi.mock('@lingui/react', () => ({
  useLingui: () => ({}),
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce(
      (result, part, index) => result + part + (index < values.length ? String(values[index]) : ''),
      '',
    ),
}));

vi.mock('@verdent/design/v2', () => ({
  Button: ({
    children,
    isDisabled,
    onClick,
  }: {
    children: React.ReactNode;
    isDisabled?: boolean;
    onClick?: () => void;
  }) => (
    <button type='button' disabled={isDisabled} onClick={onClick}>
      {children}
    </button>
  ),
}));

vi.mock('lucide-react', () => ({
  Loader2: () => <span data-testid='loader' />,
}));

vi.mock('@/components/SettingsPage/pluginConstants', () => ({
  getPluginIcon: mocks.getPluginIcon,
}));

vi.mock('@/components/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' as const }),
}));

vi.mock('@/services/MCPCacheService', () => ({
  mcpCacheService: {
    getMCPAuthState: mocks.getMCPAuthState,
    isAuthenticating: mocks.isAuthenticating,
    startAuth: mocks.startAuth,
  },
}));

import { MCPUnauthorizedCard } from './MCPUnauthorizedCard';

function findButton(container: HTMLElement, label: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll('button')).find(button =>
    button.textContent?.includes(label),
  );
}

describe('MCPUnauthorizedCard standalone MCP behavior', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getPluginIcon.mockReturnValue('');
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('renders the generic plugin icon without loading a legacy plugin catalog', async () => {
    await act(async () => root.render(<MCPUnauthorizedCard serverName='standalone-custom' />));

    expect(container.textContent).toContain('Connect with standalone-custom');
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('falls back to the generic plugin icon when the logo fails to load', async () => {
    mocks.getPluginIcon.mockImplementation(({ name }: { name: string }) =>
      name === 'broken-logo' ? '/broken-logo.svg' : '',
    );
    await act(async () => root.render(<MCPUnauthorizedCard serverName='broken-logo' />));

    const logo = container.querySelector('img');
    expect(logo).not.toBeNull();

    await act(async () => logo?.dispatchEvent(new Event('error')));
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('keeps Authenticate and Skip actions independent from plugin catalog state', async () => {
    const onSkip = vi.fn();
    await act(async () =>
      root.render(<MCPUnauthorizedCard serverName='standalone-custom' onSkip={onSkip} />),
    );

    await act(async () => findButton(container, 'Authenticate')?.click());
    expect(mocks.startAuth).toHaveBeenCalledWith('standalone-custom');

    await act(async () => findButton(container, 'Skip')?.click());
    expect(onSkip).toHaveBeenCalledOnce();
    expect(container.textContent).toBe('');
  });
});

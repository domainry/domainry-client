import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  state: vi.fn(),
  refresh: vi.fn(),
  configure: vi.fn(),
}));

vi.mock('../../services/IPCService', () => ({
  ipcService: { enterprise: mocks },
}));

vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@lingui/react', () => ({
  useLingui: () => ({ i18n: {} }),
  Trans: ({
    children,
    message,
    id,
  }: {
    children?: React.ReactNode;
    message?: string;
    id?: string;
  }) => <>{children ?? message ?? id ?? ''}</>,
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce(
      (result, part, index) => result + part + (index < values.length ? String(values[index]) : ''),
      '',
    ),
}));

vi.mock('@verdent/design/v2', () => ({
  Button: ({ children, onPress }: { children: React.ReactNode; onPress?: () => void }) => (
    <button type='button' onClick={onPress}>
      {children}
    </button>
  ),
  Input: ({ value, onValueChange }: { value: string; onValueChange: (value: string) => void }) => (
    <input value={value} onChange={event => onValueChange(event.target.value)} />
  ),
}));

vi.mock('./SettingsComponents', () => ({
  SettingsCard: ({ children }: { children: React.ReactNode }) => <section>{children}</section>,
  SettingsCardDivider: () => <hr />,
  SettingsCardRow: ({
    children,
    label,
    description,
  }: {
    children: React.ReactNode;
    label: React.ReactNode;
    description: React.ReactNode;
  }) => (
    <div>
      {label}
      {description}
      {children}
    </div>
  ),
  SettingsGroup: ({ children, title }: { children: React.ReactNode; title: React.ReactNode }) => (
    <div>
      {title}
      {children}
    </div>
  ),
  settingsInputClassNames: {},
  settingsOutlineButtonClass: '',
}));

import { EnterpriseSection } from './EnterpriseSection';

describe('EnterpriseSection', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    mocks.state.mockResolvedValue({
      origin: 'https://enterprise.example.com',
      knowledgeOrigin: 'https://knowledge.example.com',
      status: 'signed_in',
      user: { userId: 'user-1', name: 'Alice', organizationId: 'engineering' },
      roles: [{ key: 'employee', label: 'Employee' }],
      permissions: [],
    });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.clearAllMocks();
  });

  it('asks only for the Enterprise origin', async () => {
    await act(async () => {
      root.render(<EnterpriseSection />);
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(container.textContent).toContain('Enterprise connection');
    const inputs = [...container.querySelectorAll('input')];
    expect(inputs[0]?.value).toBe('https://enterprise.example.com');
    expect(inputs).toHaveLength(1);
    expect(container.textContent).not.toContain('Knowledge address');
    expect(container.textContent).not.toContain('Connection status');
    expect(container.textContent).not.toContain('Enterprise account');
    expect(container.textContent).not.toContain('Alice');
  });
});

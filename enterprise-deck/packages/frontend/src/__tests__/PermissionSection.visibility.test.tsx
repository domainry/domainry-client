import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import type { ReactNode } from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  appController: {
    isTsAgentMode: true,
    settings: {
      permission_tier: 'yolo',
    },
    updateSettings: vi.fn(),
  },
  readVerdentFile: vi.fn(),
  writeVerdentFile: vi.fn(),
  showErrorToast: vi.fn(),
}));

vi.mock('@verdent/design', () => ({
  Textarea: ({
    placeholder,
    value,
    onValueChange,
    isDisabled,
  }: {
    placeholder?: string;
    value?: string;
    onValueChange?: (value: string) => void;
    isDisabled?: boolean;
  }) => (
    <textarea
      aria-label={placeholder}
      defaultValue={value}
      disabled={isDisabled}
      onChange={event => onValueChange?.(event.target.value)}
    />
  ),
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    String.raw({ raw: strings }, ...values),
}));

vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('../models/AppController', () => ({
  appController: mocks.appController,
}));

vi.mock('../services/IPCService', () => ({
  ipcService: {
    file: {
      readVerdentFile: mocks.readVerdentFile,
      writeVerdentFile: mocks.writeVerdentFile,
    },
  },
}));

import { PermissionSection } from '../components/SettingsPage/PermissionSection';
import type { SettingsPageViewModel } from '../components/SettingsPage/SettingsPageViewModel';

function createSettingsPageVM(): SettingsPageViewModel {
  return {
    showErrorToast: mocks.showErrorToast,
  } as unknown as SettingsPageViewModel;
}

function renderWithI18n() {
  const container = document.createElement('div');
  document.body.appendChild(container);

  const root = createRoot(container);

  return {
    container,
    root,
  };
}

describe('PermissionSection visibility', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    i18n.load('en', {});
    i18n.activate('en');
    mocks.readVerdentFile.mockResolvedValue({ success: false });
    mocks.writeVerdentFile.mockResolvedValue(undefined);
    mocks.showErrorToast.mockReset();
    mocks.appController.updateSettings.mockReset();
    mocks.appController.settings.permission_tier = 'yolo';
  });

  afterEach(async () => {
    if (root) {
      await act(async () => {
        root?.unmount();
      });
    }
    container?.remove();
    root = null;
    container = null;
  });

  async function renderPermissionSection(isTsAgentMode: boolean) {
    mocks.appController.isTsAgentMode = isTsAgentMode;

    const renderResult = renderWithI18n();

    container = renderResult.container;
    root = renderResult.root;

    await act(async () => {
      root?.render(
        <I18nProvider i18n={i18n}>
          <PermissionSection settingsPageVM={createSettingsPageVM()} />
        </I18nProvider>,
      );
    });
  }

  it('shows allowed paths in ts-agent mode', async () => {
    await renderPermissionSection(true);

    expect(container?.textContent).not.toContain('Permission Mode');
    expect(container?.textContent).toContain('Allowed paths');
    expect(container?.textContent).toContain('Allow rules');
  });

  it('hides allowed paths outside ts-agent mode', async () => {
    await renderPermissionSection(false);

    expect(container?.textContent).not.toContain('Permission Mode');
    expect(container?.textContent).not.toContain('Allowed paths');
    expect(container?.textContent).toContain('Allow rules');
  });
});

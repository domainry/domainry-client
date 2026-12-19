import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  appController: {
    user: {
      canSeeByok: true,
      canUseByok: true,
      byokUnavailableReason: null,
      isEcoMode: false,
      currentContext: { type: 'team', teamId: 'team-1', teamName: 'codeck-team' },
    },
    settings: {
      internal: {
        enableTeamByok: true,
      },
      managerModels: {
        workerMode: 'auto',
      },
      ab_params: {},
    },
    teamApiKeyProviders: [] as Array<{ teamId: string; configId?: string }>,
    byokCatalog: [],
    byokProviders: [],
    agentModels: [] as Array<{
      key: string;
      label: string;
      providerConfigId?: string;
    }>,
    refreshByokCatalog: vi.fn().mockResolvedValue(undefined),
    refreshAgentModelsForSelector: vi.fn().mockResolvedValue(undefined),
    refreshManagedAgentModels: vi.fn().mockResolvedValue(undefined),
    loadTeamApiKeys: vi.fn().mockResolvedValue([]),
    deleteByokProvider: vi.fn(),
    deleteByokModel: vi.fn(),
    saveByokProvider: vi.fn(),
    validateByokProvider: vi.fn(),
    toggleByokProvider: vi.fn(),
    toggleByokModel: vi.fn(),
  },
  message: {
    success: vi.fn(),
  },
  toastController: {
    success: vi.fn(),
    info: vi.fn(),
  },
  telemetryService: {
    log: vi.fn(),
  },
  enterpriseIdentityModel: {
    state: {
      status: 'unconfigured',
      roles: [],
      permissions: [],
    } as {
      origin?: string;
      status: string;
      roles: unknown[];
      permissions: string[];
    } | null,
    load: vi.fn(),
  },
}));

mocks.enterpriseIdentityModel.load.mockImplementation(async () => {
  if (!mocks.enterpriseIdentityModel.state) {
    throw new Error('Enterprise state unavailable');
  }
  return mocks.enterpriseIdentityModel.state;
});

function formatMessage(strings: TemplateStringsArray, values: unknown[]): string {
  return strings.reduce(
    (result, part, index) => result + part + (index < values.length ? String(values[index]) : ''),
    '',
  );
}

function renderTransValue(props: {
  children?: React.ReactNode;
  id?: string;
  message?: string;
}): React.ReactNode {
  return props.children ?? props.id ?? props.message ?? null;
}

vi.mock('mobx-react-lite', () => ({
  observer: <T,>(component: T) => component,
}));

vi.mock('@lingui/react', () => ({
  useLingui: () => ({}),
  Trans: (props: { children?: React.ReactNode; id?: string; message?: string }) => (
    <>{renderTransValue(props)}</>
  ),
}));

vi.mock('@lingui/react/macro', () => ({
  Trans: (props: { children?: React.ReactNode; id?: string; message?: string }) => (
    <>{renderTransValue(props)}</>
  ),
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => formatMessage(strings, values),
}));

vi.mock('@verdent/design', () => ({
  cn: (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(' '),
  OverlayScroll: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  Tooltip: ({
    children,
  }: {
    children?: React.ReactNode;
    content?: React.ReactNode;
    isDisabled?: boolean;
    placement?: string;
  }) => <>{children}</>,
}));

vi.mock('@verdent/design/icons', () => ({
  IncreaseIcon: () => <span data-testid='increase-icon' />,
  PlusAddIcon: () => <span data-testid='plus-add-icon' />,
}));

vi.mock('@verdent/design/v2', () => ({
  Button: ({
    children,
    onPress,
    isDisabled,
    endContent: _endContent,
    ...props
  }: {
    children?: React.ReactNode;
    onPress?: () => void;
    isDisabled?: boolean;
    endContent?: React.ReactNode;
  }) => (
    <button type='button' onClick={onPress} disabled={isDisabled} {...props}>
      {children}
    </button>
  ),
  Message: mocks.message,
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));

vi.mock('@/components/Toast', () => ({
  toastController: mocks.toastController,
}));

vi.mock('../../../models/AppController', () => ({
  appController: mocks.appController,
}));

vi.mock('../../../models/EnterpriseIdentityModel', () => ({
  enterpriseIdentityModel: mocks.enterpriseIdentityModel,
}));

vi.mock('../../../services/TelemetryService', () => ({
  telemetryService: mocks.telemetryService,
}));

vi.mock('./ApiKeyModal', () => ({
  ApiKeyModal: ({ isOpen }: { isOpen: boolean }) => (
    <div data-testid='api-key-modal' data-open={String(isOpen)} />
  ),
}));

vi.mock('./ModelServerModal', () => ({
  ModelServerModal: ({ isOpen }: { isOpen: boolean }) => (
    <div data-testid='api-key-modal' data-open={String(isOpen)} />
  ),
}));

vi.mock('./TeamApiKeysSection', () => ({
  TeamApiKeyModal: () => null,
}));

vi.mock('./ByokSubagentGuidance', () => ({
  ByokSubagentGuidance: () => <div>BYOK Guidance</div>,
}));

vi.mock('./CliAgentModal', () => ({
  CliAgentModal: () => null,
}));

vi.mock('./ConfigureModelsTab', () => ({
  ConfigureModelsTab: ({ activeTab }: { activeTab: string }) => (
    <div data-testid='configure-models-active-tab'>{activeTab}</div>
  ),
}));

vi.mock('./EnterpriseModelsSection', () => ({
  EnterpriseModelsSection: ({ models }: { models: Array<{ label: string }> }) => (
    <div data-testid='enterprise-models-section'>
      {models.map(model => model.label).join(',')}
    </div>
  ),
}));

vi.mock('./PresetModelsTab', () => ({
  PresetModelsTab: () => <div>Preset Models Tab</div>,
}));

vi.mock('./byokTelemetry', () => ({
  buildByokDeleteModelTelemetryEvent: vi.fn(),
  buildByokTelemetryEvent: vi.fn(),
}));

import { ModelsSection } from './ModelsSection';

describe('ModelsSection', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    mocks.appController.user.canSeeByok = true;
    mocks.appController.user.canUseByok = true;
    mocks.appController.user.byokUnavailableReason = null;
    mocks.appController.user.currentContext = {
      type: 'team',
      teamId: 'team-1',
      teamName: 'codeck-team',
    };
    mocks.appController.settings.internal.enableTeamByok = true;
    mocks.appController.teamApiKeyProviders = [];
    mocks.appController.agentModels = [];
    mocks.enterpriseIdentityModel.state = {
      status: 'unconfigured',
      roles: [],
      permissions: [],
    };

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    mocks.appController.refreshByokCatalog.mockClear();
    mocks.appController.refreshAgentModelsForSelector.mockClear();
    mocks.appController.refreshManagedAgentModels.mockClear();
    mocks.appController.loadTeamApiKeys.mockClear();
    mocks.enterpriseIdentityModel.load.mockClear();
  });

  it('disables Add API key in team context when no team BYOK group is configured', () => {
    mocks.appController.user.canUseByok = false;
    mocks.appController.user.byokUnavailableReason = 'No team BYOK group is configured.';

    act(() => {
      root.render(<ModelsSection initialTab='configure' />);
    });

    const addApiKeyButton = container.querySelector(
      '[data-testid="settings-models-add-api-key-button"]',
    );

    expect(addApiKeyButton).toBeTruthy();
    expect(addApiKeyButton?.hasAttribute('disabled')).toBe(true);
  });

  it('opens an explicit CLI agents deep link without remapping it', () => {
    act(() => {
      root.render(<ModelsSection initialTab='cli-agents' />);
    });

    expect(container.querySelector('[data-testid="configure-models-active-tab"]')?.textContent).toBe(
      'cli-agents',
    );
  });

  it('maps legacy presets links to direct model configuration', () => {
    act(() => {
      root.render(<ModelsSection initialTab='presets' />);
    });

    expect(container.querySelector('[data-testid="configure-models-active-tab"]')?.textContent).toBe(
      'api-keys',
    );
  });

  it('still treats Team BYOK as enabled when the legacy internal flag is false', () => {
    mocks.appController.settings.internal.enableTeamByok = false;
    mocks.appController.user.canUseByok = false;
    mocks.appController.user.byokUnavailableReason = 'No team BYOK group is configured.';

    act(() => {
      root.render(<ModelsSection initialTab='configure' />);
    });

    const addApiKeyButton = container.querySelector(
      '[data-testid="settings-models-add-api-key-button"]',
    );

    expect(addApiKeyButton).toBeTruthy();
    expect(addApiKeyButton?.hasAttribute('disabled')).toBe(true);
  });

  it('keeps Add API key enabled when the current team has a BYOK group', () => {
    mocks.appController.teamApiKeyProviders = [
      {
        teamId: 'team-1',
        configId: 'config-prod',
      },
    ];

    act(() => {
      root.render(<ModelsSection initialTab='configure' />);
    });

    const addApiKeyButton = container.querySelector(
      '[data-testid="settings-models-add-api-key-button"]',
    );

    expect(addApiKeyButton).toBeTruthy();
    expect(addApiKeyButton?.hasAttribute('disabled')).toBe(false);
  });

  it('opens the API keys tab and Add API key modal for the add-api-key action', () => {
    mocks.appController.user.currentContext.type = 'personal';

    act(() => {
      root.render(
        <ModelsSection initialTab='api-keys' initialAction='add-api-key' entryToken={1} />,
      );
    });

    expect(container.querySelector('[data-testid="configure-models-active-tab"]')?.textContent).toBe(
      'api-keys',
    );
    expect(container.querySelector('[data-testid="api-key-modal"]')?.getAttribute('data-open')).toBe(
      'true',
    );
  });

  it('uses the Enterprise model catalog instead of local model service settings', async () => {
    mocks.enterpriseIdentityModel.state = {
      origin: 'http://127.0.0.1:8081',
      status: 'signed_in',
      roles: [],
      permissions: [],
    };
    mocks.appController.agentModels = [
      {
        key: 'byok:enterprise:deepseek:deepseek-chat',
        label: 'DeepSeek Flash Enterprise',
        providerConfigId: 'enterprise:deepseek',
      },
      {
        key: 'byok:local:deepseek-chat',
        label: 'Local model',
        providerConfigId: 'local-provider',
      },
    ];

    await act(async () => {
      root.render(<ModelsSection initialTab='cli-agents' />);
    });

    expect(container.querySelector('[data-testid="enterprise-models-section"]')?.textContent).toBe(
      'DeepSeek Flash Enterprise',
    );
    expect(container.querySelector('[data-testid="configure-models-active-tab"]')).toBeNull();
    expect(container.querySelector('[data-testid="settings-models-add-api-key-button"]')).toBeNull();
    expect(container.querySelector('[data-testid="settings-models-add-cli-agent-button"]')).toBeNull();
    expect(mocks.appController.refreshManagedAgentModels).toHaveBeenCalledTimes(1);
    expect(mocks.appController.refreshByokCatalog).not.toHaveBeenCalled();
  });
});

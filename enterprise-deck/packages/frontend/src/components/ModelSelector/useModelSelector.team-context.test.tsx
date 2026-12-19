import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('@lingui/react', () => ({
  useLingui: () => ({}),
}));

const mocks = vi.hoisted(() => ({
  messageInfo: vi.fn(),
  upgradeModalController: {
    show: vi.fn(),
  },
  appController: {
    agentModels: [
      {
        key: 'gpt-5',
        label: 'GPT-5',
        icon: 'openai',
        enabled: true,
        isCustom: false,
        supportsImages: true,
      },
      {
        key: 'byok:openai/gpt-4.1',
        label: 'GPT-4.1 Personal',
        icon: 'openai',
        enabled: true,
        isCustom: true,
        providerType: 'openai',
        supportsImages: true,
        status: 'valid',
      },
    ],
    teamApiKeyProviders: [
      {
        teamId: 'team-1',
        teamName: 'codeck-team',
        configId: 'config-prod',
        configName: 'prod',
        providerId: 'openai',
        protocol: 'openai',
        providerLabel: 'OpenAI',
        apiKey: 'sk-team',
        baseUrl: 'https://api.openai.com/v1',
        enabled: true,
        models: [
          { modelId: 'gpt-4o', displayName: 'GPT-4o', enabled: true },
          { modelId: 'Kimi-K3', displayName: 'Kimi-K3', enabled: true },
        ],
        status: 'ok',
        role: 'owner',
      },
      {
        teamId: 'team-2',
        teamName: 'design-team',
        configId: 'config-design',
        configName: 'design',
        providerId: 'anthropic',
        providerLabel: 'Anthropic',
        apiKey: 'sk-other-team',
        baseUrl: 'https://api.anthropic.com',
        enabled: true,
        models: [{ modelId: 'claude-sonnet-4-6', displayName: 'Sonnet 4.6', enabled: true }],
        status: 'ok',
        role: 'owner',
      },
    ],
    byokCatalog: [
      {
        type: 'openai',
        label: 'OpenAI',
        icon: 'openai',
        models: [
          {
            modelId: 'gpt-4o',
            label: 'GPT-4o',
            icon: 'openai',
            contextWindow: '128K',
            reasoningLevels: [{ level: 2, label: 'Medium' }],
          },
        ],
      },
    ],
    settings: {
      agentModels: [{ key: 'gpt-5', enabled: true }],
      smartSuggestionsEnabled: true,
    },
    presetModel: {
      allPresets: [],
      getDisplayName: () => 'GPT-5',
      findPreset: () => undefined,
    },
    updateSettings: vi.fn(async () => {}),
    isModelRestrictedForCurrentUser: vi.fn(() => false),
    user: {
      canUseByok: true,
      hasEcoModeAccess: true,
      isEcoMode: false,
      currentContext: { type: 'team' as const, teamId: 'team-1', teamName: 'codeck-team' },
      isEcoModelKey: () => false,
    },
  },
}));

vi.mock('@/models/AppController', () => ({
  appController: mocks.appController,
}));

vi.mock('@verdent/design/v2', () => ({
  Message: {
    info: mocks.messageInfo,
  },
}));

vi.mock('@/components/Chatbox/logChatbox', () => ({
  buildInputboxModelSet: vi.fn(),
  logSwitchMultiModel: vi.fn(),
}));

vi.mock('@/utils/byokProviderLabel', () => ({
  getByokProviderLabel: () => 'OpenAI',
}));

vi.mock('@/utils/modelLookup', () => ({
  findPreferredModelByKey: (
    models: Array<{ key: string; isEcoModel?: boolean }>,
    modelKey: string,
    preferEco: boolean,
  ) => {
    const matchedModels = models.filter(model => model.key === modelKey);
    if (preferEco) {
      return matchedModels.find(model => model.isEcoModel === true) ?? matchedModels[0];
    }
    return matchedModels.find(model => model.isEcoModel !== true) ?? matchedModels[0];
  },
  getContextScopedAgentModels: (
    models: Array<{ isCustom?: boolean }>,
    context: { type: string },
  ) => (context.type === 'team' ? models.filter(model => model.isCustom !== true) : models),
  getMergedAgentModels: (runtimeModels: unknown[]) => runtimeModels,
  getDisplayAgentModels: (models: unknown[]) => models,
}));

vi.mock('@/utils/thinkLevel', () => ({
  ensureCompatibleThinkLevel: () => 0,
  findClosestThinkLevel: () => 0,
  getDefaultThinkLevel: () => 0,
}));

vi.mock('./modelDisplayName', () => ({
  formatModelDisplayName: (label: string) => label,
}));

vi.mock('./modelOptionState', () => ({
  isSingleModelOptionDisabledInEcoMode: () => false,
}));

vi.mock('./smartSuggestions', () => ({
  shouldAutoDisableSmartSuggestions: () => false,
}));

vi.mock('./UpgradeModal', () => ({
  upgradeModalController: mocks.upgradeModalController,
}));

import { buildInputboxModelSet } from '@/components/Chatbox/logChatbox';
import type { SingleModelOption } from './useModelSelector';
import { useModelSelector } from './useModelSelector';

function createChatboxData() {
  return {
    agentModel: 'gpt-5',
    thinkLevel: 0,
    selection: { type: 'single' as const, id: 'gpt-5', thinkLevel: 0 },
    configedByUser: false,
    multiModel: false,
    selectedMultiModels: [] as string[],
    mode: 'normal' as const,
    planModel: '',
    setUserConfiged: vi.fn(),
    setSelection: vi.fn(),
    selectAutoModel: vi.fn(),
    restoreManualModelSelection: vi.fn(),
    setMultiModel: vi.fn(),
    toggleMultiModelSelection: vi.fn(),
  };
}

function Probe({
  onOptions,
  onSelector,
  onModelSwitch,
  chatboxData = createChatboxData(),
}: {
  onOptions: (options: SingleModelOption[]) => void;
  onSelector?: (selector: ReturnType<typeof useModelSelector>) => void;
  onModelSwitch?: Parameters<typeof useModelSelector>[0]['onModelSwitch'];
  chatboxData?: ReturnType<typeof createChatboxData>;
}) {
  const result = useModelSelector({
    chatboxData: chatboxData as never,
    enableKeyboardNavigation: false,
    onModelSwitch,
  });

  onOptions(result.singleModelOptions);
  onSelector?.(result);
  return null;
}

describe('useModelSelector team context', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mocks.appController.user.currentContext = {
      type: 'team',
      teamId: 'team-1',
      teamName: 'codeck-team',
    };
    mocks.appController.settings.internal = undefined;
    mocks.appController.settings.agentModels = [{ key: 'gpt-5', enabled: true }];
    mocks.appController.isModelRestrictedForCurrentUser.mockReturnValue(false);
    mocks.upgradeModalController.show.mockReset();
    mocks.messageInfo.mockReset();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('shows only current team direct models in team context', () => {
    let options: SingleModelOption[] = [];

    act(() => {
      root.render(<Probe onOptions={value => (options = value)} />);
    });

    expect(options.map(option => option.modelKey)).not.toContain('gpt-5');
    expect(options.map(option => option.modelKey)).toContain('team:team-1:config-prod:gpt-4o');
    expect(options.map(option => option.modelKey)).not.toContain(
      'team:team-2:config-design:claude-sonnet-4-6',
    );
    expect(options.map(option => option.modelKey)).not.toContain('byok:openai/gpt-4.1');
  });

  it('carries personal byok adaptation capabilities into team selector models', async () => {
    let options: SingleModelOption[] = [];
    let selector: ReturnType<typeof useModelSelector> | undefined;
    const chatboxData = createChatboxData();

    await act(async () => {
      root.render(
        <Probe
          onOptions={value => (options = value)}
          onSelector={value => (selector = value)}
          chatboxData={chatboxData}
        />,
      );
    });

    const knownModel = options.find(option => option.modelKey.endsWith(':gpt-4o'));
    const basicModel = options.find(option => option.modelKey.endsWith(':Kimi-K3'));

    expect(knownModel?.modelConfig).toMatchObject({
      contextWindow: '128K',
      isBasicAdaptation: false,
      supportsReasoningEffort: true,
    });
    expect(basicModel?.modelConfig).toMatchObject({
      contextWindow: '200K',
      isBasicAdaptation: true,
    });

    await act(async () => {
      await selector?.handleSingleModelSelect(basicModel!);
    });

    expect(mocks.messageInfo).toHaveBeenCalledWith(
      '当前模型尚未完成平台适配。上下文窗口将默认为 256K',
    );
  });

  it('hides builtin models disabled in model settings', () => {
    let options: SingleModelOption[] = [];
    mocks.appController.settings.agentModels = [{ key: 'gpt-5', enabled: false }];

    act(() => {
      root.render(<Probe onOptions={value => (options = value)} />);
    });

    expect(options.map(option => option.modelKey)).not.toContain('gpt-5');
  });





  it('reports single and multi-model switch targets after changing selection', async () => {
    let options: SingleModelOption[] = [];
    let selector: ReturnType<typeof useModelSelector> | undefined;
    const onModelSwitch = vi.fn();

    await act(async () => {
      root.render(
        <Probe
          onOptions={value => (options = value)}
          onSelector={value => (selector = value)}
          onModelSwitch={onModelSwitch}
        />,
      );
    });

    await act(async () => {
      await selector?.handleSingleModelSelect(options.find(option => option.modelKey === 'team:team-1:config-prod:gpt-4o')!);
    });
    act(() => {
      selector?.setMultiModel(true);
    });

    expect(onModelSwitch).toHaveBeenNthCalledWith(1, 'inputbox_switch_model', undefined, undefined);
    expect(onModelSwitch).toHaveBeenNthCalledWith(
      2,
      'inputbox_switch_multiple_model',
      undefined,
      undefined,
    );
  });

  it('still applies a multi-model value when it is already selected', async () => {
    let selector: ReturnType<typeof useModelSelector> | undefined;
    const chatboxData = createChatboxData();
    chatboxData.multiModel = true;
    chatboxData.selectedMultiModels.push('gpt-5');

    await act(async () => {
      root.render(
        <Probe
          onOptions={() => {}}
          onSelector={value => (selector = value)}
          chatboxData={chatboxData}
        />,
      );
    });

    act(() => {
      selector?.setMultiModel(true);
    });

    expect(chatboxData.setMultiModel).toHaveBeenCalledWith(true);
  });

  it('restores a manual model before enabling multi-model from Auto', async () => {
    let selector: ReturnType<typeof useModelSelector> | undefined;
    const chatboxData = createChatboxData();
    chatboxData.agentModel = 'auto:balance';
    chatboxData.selection = { type: 'single', id: 'auto:balance', thinkLevel: 0 };
    chatboxData.restoreManualModelSelection.mockImplementation(() => {
      chatboxData.agentModel = 'gpt-5';
      chatboxData.selection = { type: 'single', id: 'gpt-5', thinkLevel: 0 };
    });

    await act(async () => {
      root.render(
        <Probe
          onOptions={() => {}}
          onSelector={value => (selector = value)}
          chatboxData={chatboxData}
        />,
      );
    });

    act(() => {
      selector?.setMultiModel(true);
    });

    expect(chatboxData.restoreManualModelSelection).toHaveBeenCalledTimes(1);
    expect(chatboxData.selectedMultiModels).toEqual(['gpt-5']);
  });

  it('reports multi-model candidate changes with independent model-set snapshots', async () => {
    let selector: ReturnType<typeof useModelSelector> | undefined;
    const chatboxData = createChatboxData();
    const onModelSwitch = vi.fn();
    chatboxData.multiModel = true;
    chatboxData.selectedMultiModels.push('gpt-5');
    chatboxData.toggleMultiModelSelection.mockImplementation((modelKey: string) => {
      chatboxData.selectedMultiModels.push(modelKey);
    });
    vi.mocked(buildInputboxModelSet).mockImplementation(({ agentModel, selectedMultiModels }) => ({
      solution_name: agentModel,
      Plan: selectedMultiModels,
      Chat: selectedMultiModels,
      Agent: selectedMultiModels,
      isCombination: selectedMultiModels.length > 1,
      multi_model: 1,
      current_model_name: agentModel,
      byok_model_supplier: '',
      byoa_supplier: '',
      enable_auto: 0,
      enable_ecomode: 0,
    }));

    await act(async () => {
      root.render(
        <Probe
          onOptions={() => {}}
          onSelector={value => (selector = value)}
          onModelSwitch={onModelSwitch}
          chatboxData={chatboxData}
        />,
      );
    });

    act(() => {
      selector?.toggleMultiModelSelection('gpt-4.1');
    });

    expect(onModelSwitch).toHaveBeenCalledWith(
      'inputbox_switch_multiple_model',
      expect.objectContaining({ Agent: ['gpt-5'] }),
      expect.objectContaining({ Agent: ['gpt-5', 'gpt-4.1'] }),
    );
  });
});

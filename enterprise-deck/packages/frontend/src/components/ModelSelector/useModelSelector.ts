import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Message } from '@verdent/design/v2';
import type { AgentModel, AgentModelIcon } from '@verdent/main/types';
import { buildAutoModelKey, isAutoModelKey, parseAutoModelKey } from '@verdent/shared';
import type { OverlayScrollbarsComponentRef } from 'overlayscrollbars-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatboxData } from '@/components/Chatbox/ChatboxData';
import {
  buildInputboxModelSet,
  type InputboxModelSwitchTarget,
  logSwitchMultiModel,
} from '@/components/Chatbox/logChatbox';
import type { ModelPreset, SystemPreset } from '@/constants/modelPreset';
import { appController } from '@/models/AppController';
import { getByokProviderLabel } from '@/utils/byokProviderLabel';
import { isExternalAgentModelKey } from '@/utils/externalAgentModel';
import {
  findPreferredModelByKey,
  getContextScopedAgentModels,
  getDisplayAgentModels,
  getMergedAgentModels,
} from '@/utils/modelLookup';
import type { ModelSet } from '@/utils/telemetryUtils';
import {
  ensureCompatibleThinkLevel,
  findClosestThinkLevel,
  getDefaultThinkLevel,
} from '@/utils/thinkLevel';
import {
  getTeamApiKeyAgentModels,
  getTeamApiKeyProvidersForContext,
} from '../../utils/teamApiKeyModels';
import { formatModelDisplayName } from './modelDisplayName';
import { shouldAutoDisableSmartSuggestions } from './smartSuggestions';
import { sortModelsForSelector } from './sortModelsForSelector';

export const MAX_MULTI_MODEL_COUNT = 5;

export type SelectionOptionType = 'preset' | 'single';

export interface PresetOption {
  type: 'preset';
  id: string;
  name: string;
  description?: string;
  agentModelKey: string;
  planModelKey: string;
  agentModelIcon: AgentModelIcon;
  supportsImages: boolean;
  isSystem: boolean;
  costMultiplier?: number;
  isAvailable: boolean;
  unavailableModelKeys: string[];
}

export interface SingleModelOption {
  type: 'single';
  optionKey: string;
  modelKey: string;
  label: string;
  icon: AgentModelIcon;
  supportsImages: boolean;
  costMultiplier?: number;
  tagline?: string;
  builtinTagline?: string;
  creditsDescription?: string;
  beta?: boolean;
  isCustom?: boolean;
  providerLabel?: string;
  status?: 'valid' | 'invalid' | 'unknown';
  isEcoModel?: boolean;
  isLimitFree?: boolean;
  cliAgentDisplayName?: string;
  /** Full capability record used by Team BYOK models outside the runtime registry. */
  modelConfig?: AgentModel;
  /** When set, the model originates from a Team API Key provider. */
  teamApiKeySource?: {
    teamId: string;
    teamName: string;
    configName?: string;
  };
}

export type ModelOption = PresetOption | SingleModelOption;

export interface UseModelSelectorOptions {
  chatboxData: ChatboxData;
  page?: string;
  externalAgentsEnabled?: boolean;
  onBeforeSelect?: (option: ModelOption) => boolean | Promise<boolean>;
  onModelSwitch?: (
    target: InputboxModelSwitchTarget,
    beforeModelSet: ModelSet | undefined,
    modelSet: ModelSet | undefined,
  ) => void;
  enableKeyboardNavigation?: boolean;
}

export interface UseModelSelectorReturn {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  selectedIndex: number;
  setSelectedIndex: (index: number) => void;
  presetOptions: PresetOption[];
  singleModelOptions: SingleModelOption[];
  modelsByVendor: Record<string, SingleModelOption[]>;
  allOptions: ModelOption[];
  currentModelKey: string;
  currentThinkLevel: number;
  displayName: string;
  displayConfig: AgentModel | undefined;
  handlePresetSelect: (option: PresetOption) => Promise<void>;
  handleSingleModelSelect: (option: SingleModelOption) => Promise<void>;
  multiModel: boolean;
  setMultiModel: (value: boolean) => void;
  selectedMultiModels: string[];
  toggleMultiModelSelection: (modelKey: string) => void;
  mouseLockRef: React.MutableRefObject<boolean>;
  itemRefs: React.MutableRefObject<(HTMLElement | null)[]>;
  containerRef: React.RefObject<OverlayScrollbarsComponentRef<'div'> | null>;
}

const EMPTY_MODELS: AgentModel[] = [];
const EMPTY_MODEL_SETTINGS: { key: string; enabled: boolean }[] = [];

const findModelConfig = (
  models: AgentModel[],
  modelKey: string,
  preferEco: boolean,
): AgentModel | undefined => {
  return findPreferredModelByKey(models, modelKey, preferEco);
};

const isEcoModelOption = (model: Pick<AgentModel, 'isEcoModel'>): boolean => {
  return model.isEcoModel === true;
};

const getInitialPresetThinkLevel = (
  model: AgentModel | undefined,
  presetId: string,
): number => {
  const preset = appController.presetModel.findPreset(presetId);
  const presetDefault = preset && preset.type === 'system' ? preset.defaultReasoningLevel : undefined;
  return presetDefault !== undefined
    ? ensureCompatibleThinkLevel(model, presetDefault)
    : getDefaultThinkLevel(model);
};

const getAvailableModelKeys = (
  models: AgentModel[],
  byokEnabled: boolean,
  ecoModeEnabled: boolean,
  ecoAccessEnabled: boolean,
): Set<string> => {
  return new Set(
    models
      .filter(model => {
        if (model.enabled === false || model.isEcoModel === true) return false;
        if (!model.isCustom && model.source !== 'byok' && !isExternalAgentModelKey(model.key)) return false;

        if (model.isEcoModel) return false;
        if (model.isEcoModel) return false;
        return true;
      })
      .map(model => model.key),
  );
};

export function useModelSelector({
  chatboxData,
  page = 'chat',
  externalAgentsEnabled,
  onBeforeSelect,
  onModelSwitch,
  enableKeyboardNavigation = true,
}: UseModelSelectorOptions): UseModelSelectorReturn {
  useLingui();
  const currentModelKey = chatboxData.agentModel;
  const currentThinkLevel = chatboxData.thinkLevel;
  const currentSelection = chatboxData.selection;

  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const mouseLockRef = useRef(false);
  // Skip the first scroll-into-view after opening so the dropdown always
  // opens scrolled to the top instead of jumping to the selected item.
  const skipInitialScrollRef = useRef(false);
  const itemRefs = useRef<(HTMLElement | null)[]>([]);
  const containerRef = useRef<OverlayScrollbarsComponentRef<'div'>>(null);

  const agentModels = appController.agentModels ?? EMPTY_MODELS;
  const agentModelSettings = appController.settings?.agentModels ?? EMPTY_MODEL_SETTINGS;
  const allModels = useMemo(
    () => getMergedAgentModels(agentModels, agentModelSettings),
    [agentModels, agentModelSettings],
  );
  const selectorRuntimeModels = useMemo(
    () => getContextScopedAgentModels(allModels, appController.user.currentContext),
    [allModels, appController.user.currentContext],
  );
  const builtinModelPreferences = useMemo(
    () => new Map(agentModelSettings.map(preference => [preference.key, preference])),
    [agentModelSettings],
  );
  const configuredSelectorRuntimeModels = useMemo(
    () =>
      selectorRuntimeModels.map(model => {
        const isBuiltinModel =
          model.isEcoModel !== true &&
          model.isCustom !== true &&
          !isExternalAgentModelKey(model.key);
        if (!isBuiltinModel) {
          return model;
        }
        return {
          ...model,
          enabled:
            builtinModelPreferences.get(model.key)?.enabled ?? model.enabled ?? true,
        };
      }),
    [builtinModelPreferences, selectorRuntimeModels],
  );
  const allPresets = appController.presetModel.allPresets.filter(preset => preset.type !== 'system');

  const byokEnabled = appController.user.canUseByok;
  const ecoAccessEnabled = false;
  const ecoModeEnabled = false;
  const smartSuggestionsEnabled = appController.settings?.smartSuggestionsEnabled ?? true;

  const displayModels = useMemo(
    () => getDisplayAgentModels(configuredSelectorRuntimeModels, ecoModeEnabled),
    [configuredSelectorRuntimeModels, ecoModeEnabled],
  );
  const allowsExternalAgents = externalAgentsEnabled !== false;
  const scopedModels = useMemo(
    () =>
      allowsExternalAgents
        ? displayModels
        : displayModels.filter(model => !isExternalAgentModelKey(model.key)),
    [allowsExternalAgents, displayModels],
  );
  const visibleModels = scopedModels.filter(model =>
    model.enabled !== false && model.isEcoModel !== true &&
    (model.isCustom === true || model.source === 'byok' || isExternalAgentModelKey(model.key)),
  );
  const availableModelKeys = useMemo(
    () => getAvailableModelKeys(scopedModels, byokEnabled, ecoModeEnabled, ecoAccessEnabled),
    [scopedModels, byokEnabled, ecoModeEnabled, ecoAccessEnabled],
  );
  const scopedPresets = useMemo(
    () =>
      allowsExternalAgents
        ? allPresets
        : allPresets.filter(preset =>
            [preset.agentModel, ...preset.planModel.split(',').filter(Boolean)].every(
              modelKey => !isExternalAgentModelKey(modelKey),
            ),
          ),
    [allPresets, allowsExternalAgents],
  );

  const initialPresetOptions: PresetOption[] = useMemo(
    () =>
      scopedPresets.map((preset: ModelPreset) => {
        const agentModel = findModelConfig(
          configuredSelectorRuntimeModels,
          preset.agentModel,
          ecoModeEnabled,
        );
        const isSystem = preset.type === 'system';
        const systemPreset = isSystem ? (preset as SystemPreset) : null;
        const presetModelKeys = [preset.agentModel, ...preset.planModel.split(',').filter(Boolean)];
        const unavailableModelKeys = presetModelKeys.filter(key => !availableModelKeys.has(key));

        return {
          type: 'preset' as const,
          id: preset.id,
          name: preset.name,
          description: systemPreset?.description,
          agentModelKey: preset.agentModel,
          planModelKey: preset.planModel,
          agentModelIcon: agentModel?.icon || 'default',
          supportsImages: agentModel?.supportsImages !== false,
          isSystem,
          costMultiplier: systemPreset?.costMultiplier,
          isAvailable: unavailableModelKeys.length === 0,
          unavailableModelKeys,
        };
      }),
    [scopedPresets, configuredSelectorRuntimeModels, ecoModeEnabled, availableModelKeys],
  );

  const presetOptions = initialPresetOptions;

  const sortedVisibleModels = sortModelsForSelector(
    visibleModels.map(model => ({
      ...model,
      cliAgentDisplayName: model.source === 'cli' ? model.cliAgentDisplayName ?? 'cli' : undefined,
    })),
  );

  const singleModelOptions: SingleModelOption[] = sortedVisibleModels.map(model => {
    const isEcoModel = isEcoModelOption(model);
    const builtinModel =
      isEcoModel && !model.isCustom
        ? allModels.find(item => item.key === model.key && item.isEcoModel !== true)
        : undefined;

    return {
      type: 'single' as const,
      optionKey: `${model.key}:${model.isEcoModel === true ? 'eco' : model.isCustom ? 'custom' : 'builtin'}`,
      modelKey: model.key,
      label: model.label,
      icon: model.icon,
      supportsImages: model.supportsImages !== false,
      costMultiplier: model.costMultiplier,
      tagline: model.tagline,
      builtinTagline: builtinModel?.tagline,
      creditsDescription: model.creditsDescription,
      beta: model.beta,
      isCustom: model.isCustom,
      providerLabel: model.isCustom
        ? (model.providerLabel ?? getByokProviderLabel(model.providerType))
        : model.providerLabel,
      status: model.status,
      isEcoModel,
      isLimitFree: model.isLimitFree,
      cliAgentDisplayName: model.cliAgentDisplayName,
      modelConfig: model,
      teamApiKeySource: model.teamApiKeySource,
    };
  });

  // Append Team API Key models. They live outside the AgentModel registry
  // (no presence in `appController.agentModels`) but appear in the picker so
  // users can pick `<model> (<configName>)`. Selection is forwarded as the
  // `team:<teamId>[:<configId>]:<modelId>` key, which `normalizeByokModelKey`
  // translates before the request reaches the agent runtime.
  const teamProviders = getTeamApiKeyProvidersForContext(
    appController.teamApiKeyProviders,
    appController.user.currentContext,
  );
  const teamModels = getTeamApiKeyAgentModels(
    appController.teamApiKeyProviders,
    appController.user.currentContext,
    appController.byokCatalog,
  );
  const teamSourceByKey = new Map<string, { teamId: string; teamName: string; configName?: string }>(
    teamProviders.flatMap(provider =>
      provider.models.map(model => [
        provider.configId
          ? `team:${provider.teamId}:${provider.configId}:${model.modelId}`
          : `team:${provider.teamId}:${model.modelId}`,
        {
          teamId: provider.teamId,
          teamName: provider.teamName,
          configName: provider.configName,
        },
      ]),
    ),
  );
  teamModels.forEach(model => {
    const source = teamSourceByKey.get(model.key);
    singleModelOptions.push({
      type: 'single',
      optionKey: model.key,
      modelKey: model.key,
      label: model.label,
      icon: model.icon,
      supportsImages: model.supportsImages !== false,
      isCustom: model.isCustom,
      providerLabel: model.providerLabel,
      modelConfig: model,
      teamApiKeySource: source,
    });
  });

  const sortedSingleModelOptions = sortModelsForSelector(singleModelOptions);
  const displaySingleModelOptions = sortedSingleModelOptions;

  const modelsByVendor: Record<string, SingleModelOption[]> = {};
  sortedSingleModelOptions.forEach(option => {
    const vendor = option.icon || 'default';
    if (!modelsByVendor[vendor]) {
      modelsByVendor[vendor] = [];
    }
    modelsByVendor[vendor].push(option);
  });

  const allOptions: ModelOption[] = [...presetOptions, ...sortedSingleModelOptions];

  const currentConfig =
    findModelConfig(selectorRuntimeModels, currentModelKey, ecoModeEnabled) ??
    findModelConfig(teamModels, currentModelKey, false);

  // Lookup the team-source for the currently selected key so the trigger can
  // show the team-config icon/label even though Team API Key models live
  // outside the AgentModel registry.
  const currentTeamModel =
    currentSelection.type === 'single' && typeof currentSelection.id === 'string'
      ? sortedSingleModelOptions.find(
          opt => opt.modelKey === currentSelection.id && opt.teamApiKeySource,
        )
      : undefined;

  const teamModelDisplayConfig: AgentModel | undefined = currentTeamModel?.modelConfig;

  const displayConfig = currentConfig || teamModelDisplayConfig || visibleModels[0];
  const displayName = currentSelection.type === 'single'
    ? displayConfig ? formatModelDisplayName(displayConfig.label, false, displayConfig.providerLabel ?? getByokProviderLabel(displayConfig.providerType)) : t`Choose model`
    : appController.presetModel.getDisplayName(currentSelection, allModels);

  const maybeDisableSmartSuggestions = useCallback(
    async (model: AgentModel | undefined) => {
      if (
        !shouldAutoDisableSmartSuggestions(
          smartSuggestionsEnabled,
          model,
        )
      ) {
        return;
      }

      try {
        await appController.updateSettings({ smartSuggestionsEnabled: false });
      } catch (error) {
        console.error('[useModelSelector] Failed to auto-disable smart suggestions:', error);
      }
    },
    [smartSuggestionsEnabled],
  );

  const getModelSet = useCallback(
    () =>
      buildInputboxModelSet({
        modelTierSelection: chatboxData.modelTierSelection,
        mode: chatboxData.mode,
        agentModel: chatboxData.agentModel,
        planModel: chatboxData.planModel,
        multiModel: chatboxData.multiModel,
        selectedMultiModels: [...chatboxData.selectedMultiModels],
      }),
    [chatboxData],
  );

  const handlePresetSelect = useCallback(
    async (option: PresetOption) => {

      if (!option.isAvailable) {
        return;
      }

      if (onBeforeSelect) {
        const shouldContinue = await onBeforeSelect(option);
        if (!shouldContinue) return;
      }

      const beforeModelSet = getModelSet();

      const agentModel = findModelConfig(
        selectorRuntimeModels,
        option.agentModelKey,
        ecoModeEnabled,
      );
      const primaryPlanModelKey = option.planModelKey.split(',')[0];
      const planModel = findModelConfig(
        selectorRuntimeModels,
        primaryPlanModelKey,
        ecoModeEnabled,
      );

      const currentThinkLevel = chatboxData.thinkLevel;
      const currentPlanThinkLevel =
        chatboxData.selection.type === 'preset'
          ? chatboxData.selection.planThinkLevel
          : currentThinkLevel;
      const hasUserThinkLevel = chatboxData.configedByUser;

      chatboxData.setUserConfiged();
      chatboxData.setSelection(
        {
          type: 'preset',
          id: option.id,
          thinkLevel: hasUserThinkLevel
            ? findClosestThinkLevel(agentModel, currentThinkLevel)
            : getInitialPresetThinkLevel(agentModel, option.id),
          planThinkLevel: hasUserThinkLevel
            ? findClosestThinkLevel(planModel, currentPlanThinkLevel)
            : getInitialPresetThinkLevel(planModel, option.id),
        },
        true,
      );

      onModelSwitch?.('inputbox_switch_model', beforeModelSet, getModelSet());

      await maybeDisableSmartSuggestions(agentModel);

      setIsOpen(false);
    },
    [
      chatboxData,
      selectorRuntimeModels,
      ecoModeEnabled,
      getModelSet,
      maybeDisableSmartSuggestions,
      onBeforeSelect,
      onModelSwitch,
    ],
  );

  const handleSingleModelSelect = useCallback(
    async (option: SingleModelOption) => {


      if (onBeforeSelect) {
        const shouldContinue = await onBeforeSelect(option);
        if (!shouldContinue) return;
      }

      const beforeModelSet = getModelSet();

      const model =
        findModelConfig(selectorRuntimeModels, option.modelKey, ecoModeEnabled) ??
        option.modelConfig;

      const hasUserThinkLevel = chatboxData.configedByUser;

      chatboxData.setUserConfiged();
      chatboxData.setSelection(
        {
          type: 'single',
          id: option.modelKey,
          thinkLevel: hasUserThinkLevel
            ? findClosestThinkLevel(model, chatboxData.thinkLevel)
            : getDefaultThinkLevel(model),
        },
        true,
      );

      onModelSwitch?.('inputbox_switch_model', beforeModelSet, getModelSet());

      await maybeDisableSmartSuggestions(model);

      setIsOpen(false);

      if (model?.isBasicAdaptation === true) {
        Message.info(t`当前模型尚未完成平台适配。上下文窗口将默认为 256K`);
      }
    },
    [
      chatboxData,
      selectorRuntimeModels,
      ecoModeEnabled,
      getModelSet,
      maybeDisableSmartSuggestions,
      onBeforeSelect,
      onModelSwitch,
    ],
  );

  const setMultiModel = useCallback(
    (value: boolean) => {
      const hasChanged = value !== chatboxData.multiModel;
      const beforeModelSet = hasChanged ? getModelSet() : undefined;
      if (value) {
        if (
          chatboxData.selection.type === 'single' &&
          isAutoModelKey(chatboxData.selection.id)
        ) {
          chatboxData.restoreManualModelSelection();
        }
        const selection = chatboxData.selection;
        let modelKeys: string[] = [];
        if (selection.type === 'single') {
          modelKeys = [selection.id];
        } else {
          const mode = chatboxData.mode;
          if (mode === 'plan') {
            modelKeys = chatboxData.planModel.split(',').filter(Boolean);
          } else {
            modelKeys = [chatboxData.agentModel];
          }
        }
        chatboxData.selectedMultiModels.splice(0);
        modelKeys.forEach(key => {
          if (!chatboxData.selectedMultiModels.includes(key)) {
            chatboxData.selectedMultiModels.push(key);
          }
        });
        logSwitchMultiModel({ page });
      }
      chatboxData.setMultiModel(value);
      if (hasChanged) {
        onModelSwitch?.('inputbox_switch_multiple_model', beforeModelSet, getModelSet());
      }
    },
    [chatboxData, getModelSet, onModelSwitch, page],
  );

  const toggleMultiModelSelection = useCallback(
    (modelKey: string) => {
      const isSelected = chatboxData.selectedMultiModels.includes(modelKey);
      if (!isSelected) {
        if (chatboxData.selectedMultiModels.length >= MAX_MULTI_MODEL_COUNT) {
          return;
        }
      } else {
        if (chatboxData.selectedMultiModels.length <= 1) {
          return;
        }
      }
      const beforeModelSet = getModelSet();
      chatboxData.toggleMultiModelSelection(modelKey);
      onModelSwitch?.('inputbox_switch_multiple_model', beforeModelSet, getModelSet());
    },
    [chatboxData, ecoModeEnabled, getModelSet, onModelSwitch, selectorRuntimeModels],
  );

  useEffect(() => {
    if (isOpen) {
      const currentIndex = allOptions.findIndex(option => {
        if (option.type === 'preset' && currentSelection.type === 'preset') {
          return option.id === currentSelection.id;
        }
        if (option.type === 'single' && currentSelection.type === 'single') {
          return option.modelKey === currentSelection.id;
        }
        return false;
      });
      setSelectedIndex(currentIndex >= 0 ? currentIndex : 0);
      // Treat the initial "open" as a non-mouse-driven selection so that hover
      // does not immediately steal the highlight; onMouseMove on items will
      // flip it back to false. The first scroll-into-view is skipped so the
      // list always opens scrolled to the top.
      mouseLockRef.current = true;
      skipInitialScrollRef.current = true;
      itemRefs.current = [];
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && selectedIndex >= 0 && selectedIndex < allOptions.length) {
      // Skip while the initial-open flag is set so the list starts at the
      // top; keyboard navigation clears the flag.
      if (skipInitialScrollRef.current) return;
      // Only scroll into view for keyboard navigation; skip for mouse hover
      // to avoid a scroll -> hover -> scroll feedback loop on partially
      // visible items at the viewport edges.
      if (!mouseLockRef.current) return;

      const selectedItem = itemRefs.current[selectedIndex];
      const containerElement = containerRef.current?.getElement();

      if (selectedItem && containerElement) {
        const itemRect = selectedItem.getBoundingClientRect();
        const containerRect = containerElement.getBoundingClientRect();

        if (itemRect.top < containerRect.top || itemRect.bottom > containerRect.bottom) {
          selectedItem.scrollIntoView({
            behavior: 'instant',
            block: 'nearest',
          });
        }
      }
    }
  }, [selectedIndex, isOpen, allOptions.length]);

  useEffect(() => {
    if (!enableKeyboardNavigation || !isOpen) return;

    const keyboardOptions = [...presetOptions, ...displaySingleModelOptions];

    const handleKeyDown = (e: KeyboardEvent) => {
      if (keyboardOptions.length === 0) return;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          e.stopPropagation();
          mouseLockRef.current = true;
          skipInitialScrollRef.current = false;
          setSelectedIndex(prev => (prev + 1) % keyboardOptions.length);
          break;

        case 'ArrowUp':
          e.preventDefault();
          e.stopPropagation();
          mouseLockRef.current = true;
          skipInitialScrollRef.current = false;
          setSelectedIndex(prev => (prev + keyboardOptions.length - 1) % keyboardOptions.length);
          break;

        case 'Enter':
          e.preventDefault();
          e.stopPropagation();
          if (selectedIndex >= 0 && selectedIndex < keyboardOptions.length) {
            const option = keyboardOptions[selectedIndex];
            if (option.type === 'preset') {
              if (!option.isAvailable) {
                return;
              }
              handlePresetSelect(option);
            } else {
              handleSingleModelSelect(option);
            }
          }
          break;

        case 'Escape':
          e.preventDefault();
          e.stopPropagation();
          setIsOpen(false);
          break;
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [
    enableKeyboardNavigation,
    isOpen,
    selectedIndex,
    ecoModeEnabled,
    presetOptions,
    displaySingleModelOptions,
    handlePresetSelect,
    handleSingleModelSelect,
  ]);

  return {
    isOpen,
    setIsOpen,
    selectedIndex,
    setSelectedIndex,
    presetOptions,
    singleModelOptions: displaySingleModelOptions,
    modelsByVendor,
    allOptions,
    currentModelKey,
    currentThinkLevel,
    displayName,
    displayConfig,


    handlePresetSelect,
    handleSingleModelSelect,


    multiModel: chatboxData.multiModel,
    setMultiModel,
    selectedMultiModels: chatboxData.selectedMultiModels,
    toggleMultiModelSelection,
    mouseLockRef,
    itemRefs,
    containerRef,
  };
}

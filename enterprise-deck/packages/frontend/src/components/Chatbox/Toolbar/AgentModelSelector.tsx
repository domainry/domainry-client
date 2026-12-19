import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ArrowDownAIcon, BalanceIcon, Fast1Icon } from '@verdent/design/icons';
import { Button, cn, Popover, PopoverTrigger, Tooltip } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import {
  type ComponentProps,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { bottomSheetService } from '@/components/BottomSheet/bottomSheetService';
import {
  type AddedModelEntry,
  ModelOption,
  ModelDropdown,
  type ModelDropdownProps,
  PresetTooltipContent,
  SelectedModelTooltip,
  useModelSelector,
} from '@/components/ModelSelector';
import {
  formatCliBadge,
  formatModelDisplayName,
  getModelDisplayNameParts,
} from '@/components/ModelSelector/modelDisplayName';
import { appController } from '@/models/AppController';
import { getByokProviderLabel } from '@/utils/byokProviderLabel';
import {
  formatEffortLevelLabel,
  getLegacyReasoningBadgeLabel,
  isModelCapabilityEditable,
  resolveModelCapabilitySelection,
  resolveModelRequestOptions,
} from '@/utils/modelCapabilityOptions';
import {
  loadModelCapabilitySelection,
  type StoredModelCapabilitySelection,
  subscribeModelCapabilitySelection,
} from '@/utils/modelCapabilitySelectionStorage';
import { getModelIcon, getModelIconByModelId } from '@/utils/modelIconMapping';
import { findPreferredModelByKey, getMergedAgentModels } from '@/utils/modelLookup';
import type { ModelSet } from '@/utils/telemetryUtils';
import { viewportStore } from '@/utils/viewport';
import { ChatboxData } from '../ChatboxData';
import type { InputboxActionTelemetryContext, InputboxModelSwitchTarget } from '../logChatbox';

import { logInputboxClick, logInputboxDisplay, logInputboxModelSwitch } from '../logChatbox';

type PopoverTriggerRef = ComponentProps<typeof Popover>['triggerRef'];

export interface AgentModelSelectorProps {
  chatboxData: ChatboxData;
  page?: string;
  isCompact?: boolean;
  /** Show only the selected model's primary name between the full and icon-only layouts. */
  isPrimaryOnly?: boolean;
  height?: number;
  triggerClassName?: string;
  buttonClassName?: string;
  labelClassName?: string;
  iconClassName?: string;
  arrowClassName?: string;
  dropdownAppearance?: ModelDropdownProps['appearance'];
  dropdownDetailsAppearance?: ModelDropdownProps['detailsAppearance'];
  dropdownDetailsInteraction?: ModelDropdownProps['detailsInteraction'];
  useStableTriggerWidth?: boolean;
  useButtonTrigger?: boolean;
  onBeforeSelect?: (option: ModelOption) => boolean | Promise<boolean>;
  enableShortcut?: boolean;
  showMultiModelToggle?: boolean;
  externalAgentsEnabled?: boolean;
  getTelemetryContext?: () => InputboxActionTelemetryContext;
}

function logEffortLevelChange(
  getTelemetryContext: AgentModelSelectorProps['getTelemetryContext'],
  effortLevel: string,
) {
  logInputboxClick('inputbox_switch_effort_level', getTelemetryContext?.() ?? {}, {
    effort_level: effortLevel,
  });
}

interface MobileModelSheetContentProps {
  addedModels: AddedModelEntry[];
  onAddedModelSelect: (modelKey: string) => Promise<void>;
  closeSheet: () => void;
}
const MobileModelSheetContent = observer(
  ({ addedModels, onAddedModelSelect, closeSheet }: MobileModelSheetContentProps) => (
    <ModelDropdown
      addedModels={addedModels}
      showChooseModel
      onAddedModelSelect={async key => {
        await onAddedModelSelect(key);
        closeSheet();
      }}
      onChooseModel={() => {
        closeSheet();
        appController.openSettings({ target: 'models' });
      }}
      onConfigureCustomModel={() => {
        closeSheet();
        appController.openSettings({
          target: 'models',
          modelsTab: 'api-keys',
          modelsAction: 'add-api-key',
        });
      }}
    />
  ),
);

function useCloseModelSelectorOnSettingsOpen(setIsOpen: (isOpen: boolean) => void) {
  useEffect(() => {
    const closeModelSelector = () => setIsOpen(false);
    appController.events.on('settings:open', closeModelSelector);
    return () => {
      appController.events.off('settings:open', closeModelSelector);
    };
  }, [setIsOpen]);
}

function useModelSelectorShortcut(
  enableShortcut: boolean,
  isOpen: boolean,
  setIsOpen: (isOpen: boolean) => void,
) {
  useEffect(() => {
    if (!enableShortcut) return;
    return appController.shortcut.listenCommand('workbench.chatPanel.chatbox.switchAIModel', () =>
      setIsOpen(!isOpen),
    );
  }, [enableShortcut, isOpen, setIsOpen]);

  useEffect(() => {
    if (!enableShortcut) return;
    if (isOpen) {
      appController.shortcut.addContext('agentModelSelectorFocused');
    } else {
      appController.shortcut.removeContext('agentModelSelectorFocused');
    }
  }, [enableShortcut, isOpen]);
}

function useAgentModelSelectorState(props: AgentModelSelectorProps) {
  const {
    chatboxData,
    page,
    isCompact = false,
    isPrimaryOnly = false,
    height,
    triggerClassName,
    buttonClassName,
    labelClassName,
    iconClassName,
    arrowClassName,
    dropdownAppearance,
    dropdownDetailsAppearance,
    dropdownDetailsInteraction,
    useStableTriggerWidth = true,
    useButtonTrigger = false,
    onBeforeSelect,
    enableShortcut = false,
    externalAgentsEnabled,
    getTelemetryContext,
  } = props;
  useLingui();

  const handleModelSwitch = useCallback(
    (
      target: InputboxModelSwitchTarget,
      beforeModelSet: ModelSet | undefined,
      modelSet: ModelSet | undefined,
    ) => {
      logInputboxModelSwitch({
        target,
        context: getTelemetryContext?.() ?? {},
        beforeModelSet,
        modelSet,
      });
    },
    [getTelemetryContext],
  );

  const {
    isOpen,
    setIsOpen,
    selectedIndex,
    setSelectedIndex,
    presetOptions,
    singleModelOptions,
    modelsByVendor,
    displayName,
    displayConfig,



    handlePresetSelect,
    handleSingleModelSelect,


    multiModel,
    setMultiModel,
    selectedMultiModels,
    toggleMultiModelSelection,
    mouseLockRef,
    itemRefs,
    containerRef,
  } = useModelSelector({
    chatboxData,
    page,
    externalAgentsEnabled,
    onBeforeSelect,
    onModelSwitch: handleModelSwitch,
  });
  useCloseModelSelectorOnSettingsOpen(setIsOpen);
  useEffect(() => {
    if (isOpen) void appController.refreshByokCatalog();
  }, [isOpen]);

  const agentModelsRaw = appController.agentModels || [];
  const agentModelSettingsRaw = appController.settings?.agentModels ?? [];
  const allModels = useMemo(
    () => getMergedAgentModels(agentModelsRaw, agentModelSettingsRaw),
    [agentModelsRaw, agentModelSettingsRaw],
  );
  const currentSelection = chatboxData.selection;
  const ecoModeEnabled = false;
  useModelSelectorShortcut(enableShortcut, isOpen, setIsOpen);

  const shouldRender = true;

  const selectedPreset =
    currentSelection.type === 'preset'
      ? presetOptions.find(p => p.id === currentSelection.id)
      : null;
  const isCustomPreset = selectedPreset && !selectedPreset.isSystem;
  const currentSingleModel =
    currentSelection.type === 'single'
      ? findPreferredModelByKey(allModels, currentSelection.id, ecoModeEnabled)
      : undefined;
  const displayedSingleModel = currentSingleModel;
  const displayedSingleModelConfig =
    displayedSingleModel ?? (currentSelection.type === 'single' ? displayConfig : undefined);
  const displayedModelBadgeLabel =
    displayedSingleModelConfig?.isCustom || displayedSingleModelConfig?.source === 'byok'
      ? (displayedSingleModelConfig.providerLabel ??
        getByokProviderLabel(displayedSingleModelConfig.providerType))
      : formatCliBadge(displayedSingleModelConfig?.cliAgentDisplayName);
  const displayNameParts = getModelDisplayNameParts(
    displayedSingleModelConfig?.label ?? displayName,
    displayedSingleModelConfig?.isEcoModel === true,
    displayedModelBadgeLabel,
    displayedSingleModelConfig?.isLimitFree === true,
    { plainProvider: true },
  );
  const addedModelRows: AddedModelEntry[] = singleModelOptions
    .filter(option => option.isEcoModel !== true)
    .map(option => {
      const modelLabel = option.label;
      const sourceModel = findPreferredModelByKey(allModels, option.modelKey, ecoModeEnabled);
      const modelSource =
        sourceModel ??
        option.modelConfig ??
        ({
          key: option.modelKey,
          label: modelLabel,
          icon: option.icon,
          costMultiplier: option.costMultiplier ?? -1,
          tagline: option.tagline ?? '',
          creditsDescription: option.creditsDescription ?? '',
          isCustom: option.isCustom,
          source: option.cliAgentDisplayName ? 'cli' : option.isCustom ? 'byok' : undefined,
          cliAgentDisplayName: option.cliAgentDisplayName,
          providerLabel: option.providerLabel,
          teamApiKeySource: option.teamApiKeySource,
        } satisfies (typeof allModels)[number]);
      const model =
        modelSource.label === modelLabel ? modelSource : { ...modelSource, label: modelLabel };
      return {
        key: option.modelKey,
        label: modelLabel,
        Icon: option.isCustom
          ? getModelIconByModelId(option.modelKey, option.icon)
          : getModelIcon(option.icon),
        model,
        onEffortLevelChange: (effortLevel: string) =>
          logEffortLevelChange(getTelemetryContext, effortLevel),
        onSettingsChange: () => {
          if (currentSelection.type !== 'single' || currentSelection.id !== option.modelKey) return;
          chatboxData.clearRestoredModelCapabilitySelection();
          chatboxData.setUserConfiged();
        },
        isLimitFree: option.isLimitFree,
        isSelected: currentSelection.type === 'single' && currentSelection.id === option.modelKey,
        legacyEffortLevel:
          currentSelection.type === 'single' && currentSelection.id === option.modelKey
            ? chatboxData.thinkLevel
            : undefined,
        onLegacyEffortChange: (level: number) => {
          if (currentSelection.type !== 'single' || currentSelection.id !== option.modelKey) {
            return;
          }
          chatboxData.setUserConfiged();
          chatboxData.setThinkLevel(level, true);
        },
      };
    });
  const capabilitySelectionSnapshot = useSyncExternalStore(
    subscribeModelCapabilitySelection,
    () => JSON.stringify(loadModelCapabilitySelection(displayedSingleModel?.key ?? '')),
    () => JSON.stringify(loadModelCapabilitySelection(displayedSingleModel?.key ?? '')),
  );
  const currentCapabilitySelection = JSON.parse(
    capabilitySelectionSnapshot,
  ) as StoredModelCapabilitySelection;
  const legacyEffortLevels =
    displayedSingleModel &&
    !isModelCapabilityEditable(displayedSingleModel) &&
    displayedSingleModel.supportsReasoningEffort === true &&
    displayedSingleModel.reasoningLevels?.length
      ? displayedSingleModel.reasoningLevels
      : undefined;
  // Match CustomModelDetails: graded levels only, level-0 entry drives the
  // thinking toggle, default applies only when it is a graded level.
  const legacyGradedLevels = legacyEffortLevels?.filter(level => level.level > 0);
  const displayedCapabilityModel =
    legacyEffortLevels && displayedSingleModel
      ? {
          ...displayedSingleModel,
          effortLevels: legacyGradedLevels?.map(({ level, label }) => ({ level, label })),
          supportsAdaptiveThinking: legacyEffortLevels.some(level => level.level === 0) === true,
          defaultEffortLevel:
            typeof displayedSingleModel.defaultReasoningLevel === 'number' &&
            displayedSingleModel.defaultReasoningLevel > 0
              ? displayedSingleModel.defaultReasoningLevel
              : undefined,
        }
      : displayedSingleModel;
  const effectiveCapabilitySelection = {
    ...currentCapabilitySelection,
    ...(legacyEffortLevels
      ? {
          effortLevel: chatboxData.thinkLevel,
          thinkingEnabled: chatboxData.thinkLevel > 0,
        }
      : {}),
  };
  const resolvedCapabilitySelection = resolveModelCapabilitySelection(
    displayedCapabilityModel,
    effectiveCapabilitySelection,
  );
  const currentModelRequestOptions = resolveModelRequestOptions(
    displayedCapabilityModel,
    effectiveCapabilitySelection,
  );
  const currentCapabilityLabel =
    displayedSingleModel && !displayedSingleModel.isCustom
      ? currentModelRequestOptions.selectedEffortLabel
        ? formatEffortLevelLabel(currentModelRequestOptions.selectedEffortLabel)
        : displayedSingleModel.reasoningLevels?.length
          ? getLegacyReasoningBadgeLabel(
              displayedSingleModel.reasoningLevels,
              chatboxData.thinkLevel,
            )
          : undefined
      : undefined;
  const multiModelDisplayName =
    multiModel && selectedMultiModels.length > 0
      ? selectedMultiModels
          .map(key => {
            const model = findPreferredModelByKey(allModels, key, ecoModeEnabled);
            return formatModelDisplayName(
              model?.label || key,
              model?.isEcoModel === true,
              getByokProviderLabel(model?.providerType),
            );
          })
          .join('、')
      : null;

  const handleAddedModelSelect = useCallback(
    async (modelKey: string) => {
      if (multiModel) setMultiModel(false);

      const option = singleModelOptions.find(item => item.modelKey === modelKey);
      if (!option) return;
      logInputboxClick(`inputbox_model_${option.modelKey}`, getTelemetryContext?.() ?? {});
      await handleSingleModelSelect(option);
    },
    [
      chatboxData,
      ecoModeEnabled,
      getTelemetryContext,
      handleSingleModelSelect,
      multiModel,
      setMultiModel,
      singleModelOptions,
    ],
  );

  const isMobile = viewportStore.isMobile;
  const openMobileSheet = useCallback(() => {
    appController.refreshAgentModelsForSelector();
    logInputboxDisplay('inputbox_switch_model', getTelemetryContext?.() ?? {});
    const sheet = bottomSheetService.show({
      title: t`Models`,
      content: (
        <MobileModelSheetContent
          addedModels={addedModelRows}
          onAddedModelSelect={handleAddedModelSelect}
          closeSheet={() => sheet.close()}
        />
      ),
    });
  }, [addedModelRows, getTelemetryContext, handleAddedModelSelect]);

  return {
    addedModelRows,
    allModels,
    arrowClassName,

    buttonClassName,
    chatboxData,
    currentCapabilityLabel,
    currentModelRequestOptions,
    currentSelection,
    displayConfig,
    displayName,
    displayNameParts,
    displayedModelBadgeLabel,
    displayedCapabilityModel,
    displayedSingleModel,
    displayedSingleModelConfig,
    dropdownAppearance,
    dropdownDetailsAppearance,
    dropdownDetailsInteraction,
    ecoModeEnabled,
    getTelemetryContext,
    handleAddedModelSelect,

    handleSingleModelSelect,
    height,
    iconClassName,
    isCompact,
    isPrimaryOnly,
    isCustomPreset,
    isMobile,
    isOpen,
    labelClassName,
    multiModel,
    multiModelDisplayName,
    openMobileSheet,
    presetOptions,
    resolvedCapabilitySelection,
    selectedMultiModels,
    setIsOpen,
    setMultiModel,
    shouldRender,
    singleModelOptions,
    triggerClassName,
    useButtonTrigger,
    useStableTriggerWidth,
  };
}

type AgentModelSelectorState = ReturnType<typeof useAgentModelSelectorState>;

function getAgentModelSelectorTooltip(state: AgentModelSelectorState) {
  if (state.multiModel && state.selectedMultiModels.length > 0) {
    return (
      <div className='flex flex-col gap-1 p-1.5'>
        {state.selectedMultiModels.map(key => {
          const model = findPreferredModelByKey(state.allModels, key, state.ecoModeEnabled);
          const Icon = model?.isCustom
            ? getModelIconByModelId(model.key, model.icon)
            : getModelIcon(model?.icon || 'default');
          return (
            <div key={key} className='flex items-center gap-1 w-full'>
              <Icon className='w-3.5 h-3.5 shrink-0' />
              <span className='text-[11px] text-black-clear-85-v2 leading-4 flex-1'>
                {model?.label || key}
              </span>
              {model?.contextWindow && (
                <span className='text-[11px] text-black-clear-45-v2 leading-4 pl-[26px]'>
                  {model.contextWindow}
                </span>
              )}
            </div>
          );
        })}
      </div>
    );
  }
  if (state.currentSelection.type === 'preset') {
    const preset = state.presetOptions.find(option => option.id === state.currentSelection.id);
    if (preset) {
      return <PresetTooltipContent preset={preset} allModels={state.allModels} />;
    }
  } else if (state.displayedSingleModelConfig) {
    return (
      <SelectedModelTooltip
        model={state.displayedCapabilityModel ?? state.displayedSingleModelConfig}
        selection={state.resolvedCapabilitySelection}
      />
    );
  }
  return <span>{state.displayName}</span>;
}

function renderAgentModelSelectorIcon(state: AgentModelSelectorState) {
  if (state.multiModel && state.selectedMultiModels.length > 1) return null;
  if (state.currentSelection.type === 'preset') {
    return (
      <BalanceIcon
        className={cn('w-3.5 h-3.5', state.isCustomPreset && 'text-primary', state.iconClassName)}
      />
    );
  }
  if (state.displayedSingleModel && state.currentModelRequestOptions.fastModeEnabled) {
    return (
      <Fast1Icon
        className={cn('w-3.5 h-3.5 text-status-success-success-v2', state.iconClassName)}
      />
    );
  }
  const IconComponent = state.displayConfig
    ? state.displayConfig.isCustom
      ? getModelIconByModelId(state.displayConfig.key, state.displayConfig.icon)
      : getModelIcon(state.displayConfig.icon)
    : getModelIcon('default');
  return <IconComponent className={cn('w-3.5 h-3.5', state.iconClassName)} />;
}

function AgentModelSelectorView({ state }: { state: AgentModelSelectorState }) {
  const {
    addedModelRows,
    allModels,
    arrowClassName,

    buttonClassName,
    currentCapabilityLabel,
    currentSelection,
    displayNameParts,
    displayedModelBadgeLabel,
    dropdownAppearance,
    dropdownDetailsAppearance,
    dropdownDetailsInteraction,
    getTelemetryContext,
    handleAddedModelSelect,
    height,
    isCompact,
    isPrimaryOnly,
    isMobile,
    isOpen,
    labelClassName,
    multiModel,
    multiModelDisplayName,
    openMobileSheet,
    selectedMultiModels,
    setIsOpen,
    shouldRender,
    triggerClassName,
    useButtonTrigger,
    useStableTriggerWidth,
  } = state;
  const popoverTriggerRef = useRef<HTMLElement>(null);
  const tooltipContent = getAgentModelSelectorTooltip(state);
  const usesSelectedTooltipCard = !multiModel && state.displayedSingleModelConfig !== undefined;
  const renderIcon = () => renderAgentModelSelectorIcon(state);

  if (!shouldRender) return null;

  const primaryDisplayLabel = multiModelDisplayName ?? displayNameParts.label;
  const triggerSecondaryLabel = displayedModelBadgeLabel
    ? displayNameParts.suffix
    : (currentCapabilityLabel ?? displayNameParts.suffix);
  const usesStableModelTrigger =
    useStableTriggerWidth &&
    !isCompact &&
    !multiModelDisplayName &&
    triggerSecondaryLabel !== undefined;
  const triggerInner = (
    <Tooltip
      content={tooltipContent}
      disableAnimation
      placement='top'
      classNames={
        usesSelectedTooltipCard
          ? {
              base: '!max-w-none',
              content: '!max-w-none !border-0 !bg-transparent !p-0 !shadow-none before:!hidden',
            }
          : undefined
      }
      isDisabled={isMobile || isOpen}
    >
      <div
        data-model-selector-trigger
        className={cn(
          'flex min-w-0 items-center justify-center outline-none gap-1 text-black-clear-65-v2',
          useButtonTrigger
            ? 'h-auto rounded-none px-0'
            : usesStableModelTrigger
              ? ''
              : 'rounded-[4px] px-1 hover:bg-black-clear-4-v2',
          isCompact && 'w-5 px-0',
          isCompact && multiModelDisplayName && 'w-[60px] gap-0',
          triggerClassName,
        )}
        style={{ height: useButtonTrigger ? undefined : (height ?? 20) }}
      >
        {usesStableModelTrigger ? (
          <span className='inline-grid min-w-0'>
            <span
              aria-hidden
              data-model-selector-width-probe='full-reserve'
              className='model-selector-width-reserve invisible col-start-1 row-start-1 inline-flex h-[20px] items-center gap-[4px] px-[4px] py-px text-[13px] leading-[20px]'
            >
              {renderIcon()}
              <span className='inline-flex items-center gap-[6px]'>
                <span className='inline-grid font-medium'>
                  {[displayNameParts.label].map(label => (
                    <span className='col-start-1 row-start-1' key={label}>
                      {label}
                    </span>
                  ))}
                </span>
                <span className='inline-grid'>
                  {[triggerSecondaryLabel].map(candidate => (
                    <span className='col-start-1 row-start-1' key={candidate}>
                      {candidate}
                    </span>
                  ))}
                </span>
              </span>
              <ArrowDownAIcon className='size-3 shrink-0' />
            </span>
            <span
              className={cn(
                'col-start-1 row-start-1 inline-flex h-[20px] w-fit items-center gap-[4px] justify-self-end rounded-[4px] px-[4px] py-px text-[13px] leading-[20px] transition-colors hover:bg-black-clear-4-v2',
                isOpen && 'bg-black-clear-4-v2',
              )}
            >
              {renderIcon()}
              <span className='inline-flex min-w-0 items-center gap-[6px]'>
                <span className='font-medium text-black-clear-65-v2'>{displayNameParts.label}</span>
                {triggerSecondaryLabel && (
                  <span className='text-black-clear-45-v2'>{triggerSecondaryLabel}</span>
                )}
              </span>
              <ArrowDownAIcon
                className={cn(
                  'size-3 shrink-0 transition-transform duration-200',
                  isOpen && 'rotate-180',
                  arrowClassName,
                )}
              />
            </span>
          </span>
        ) : (
          renderIcon()
        )}
        <span
          aria-hidden
          data-model-selector-width-probe='full'
          className='pointer-events-none invisible absolute inline-flex h-[20px] items-center gap-[4px] rounded-[4px] px-[4px] py-px text-[13px] leading-[20px]'
        >
          {renderIcon()}
          <span className='inline-flex min-w-0 items-center gap-[4px]'>
            <span className='font-medium'>{displayNameParts.label}</span>
            {triggerSecondaryLabel && <span>{triggerSecondaryLabel}</span>}
          </span>
          <ArrowDownAIcon className='size-3 shrink-0' />
        </span>
        {!usesStableModelTrigger && (
          <span
            aria-hidden
            data-model-selector-width-probe='full-reserve'
            className='pointer-events-none invisible absolute inline-flex h-[20px] items-center gap-[4px] rounded-[4px] px-[4px] py-px text-[13px] leading-[20px]'
          >
            {renderIcon()}
            <span className='inline-flex items-center gap-[4px]'>
              <span className='inline-grid font-medium'>
                {[displayNameParts.label].map(label => (
                  <span className='col-start-1 row-start-1' key={label}>
                    {label}
                  </span>
                ))}
              </span>
              <span className='inline-grid'>
                {[triggerSecondaryLabel].map(candidate => (
                  <span className='col-start-1 row-start-1' key={candidate}>
                    {candidate}
                  </span>
                ))}
              </span>
            </span>
            <ArrowDownAIcon className='size-3 shrink-0' />
          </span>
        )}
        <span
          aria-hidden
          data-model-selector-width-probe='primary'
          className='pointer-events-none invisible absolute inline-flex h-[20px] items-center gap-[4px] rounded-[4px] px-[4px] py-px text-[13px] leading-[20px]'
        >
          {renderIcon()}
          <span data-model-selector-primary-label-probe className='font-medium'>
            {primaryDisplayLabel}
          </span>
          <ArrowDownAIcon className='size-3 shrink-0' />
        </span>
        {!usesStableModelTrigger && !isCompact && !isPrimaryOnly && multiModelDisplayName && (
          <>
            <span
              className={cn(
                'max-w-[130px] min-w-0 flex-1 truncate text-[13px] leading-[20px] text-black-clear-65-v2',
                labelClassName,
              )}
            >
              {multiModelDisplayName}
            </span>
            {selectedMultiModels.length > 1 && (
              <>
                <span className='text-black-clear-10-v2 pb-[4px]'>|</span>
                <span
                  className={cn(
                    'text-[13px] leading-[20px] whitespace-nowrap text-black-clear-85-v2',
                    labelClassName,
                  )}
                >
                  {selectedMultiModels.length} {t`Models`}
                </span>
              </>
            )}
            <ArrowDownAIcon
              className={cn(
                'w-3 h-3 transition-transform duration-200',
                isOpen && 'rotate-180',
                arrowClassName,
              )}
            />
          </>
        )}
        {!usesStableModelTrigger && !isCompact && !isPrimaryOnly && !multiModelDisplayName && (
          <>
            <span
              className={cn(
                'flex min-w-0 flex-1 items-center overflow-hidden text-[13px] leading-[20px]',
                'gap-[4px] text-black-clear-65-v2',
                labelClassName,
              )}
            >
              <span className='min-w-0 truncate font-medium text-black-clear-65-v2'>
                {displayNameParts.label}
              </span>
              {triggerSecondaryLabel && (
                <span className='shrink-0 whitespace-pre text-black-clear-45-v2'>
                  {triggerSecondaryLabel}
                </span>
              )}
            </span>
            <ArrowDownAIcon
              className={cn(
                'w-3 h-3 transition-transform duration-200',
                isOpen && 'rotate-180',
                arrowClassName,
              )}
            />
          </>
        )}
        {!usesStableModelTrigger && isPrimaryOnly && (
          <>
            <span
              data-model-selector-primary-label
              className='min-w-0 truncate whitespace-nowrap text-[13px] font-medium leading-[20px] text-black-clear-65-v2'
              style={{ maxWidth: 'var(--model-selector-primary-max-width)' }}
            >
              {primaryDisplayLabel}
            </span>
            <ArrowDownAIcon
              className={cn(
                'size-3 shrink-0 transition-transform duration-200',
                isOpen && 'rotate-180',
                arrowClassName,
              )}
            />
          </>
        )}
        {isCompact && multiModel && (
          <span
            className={cn(
              'text-[13px] leading-[20px] whitespace-nowrap text-black-clear-85-v2',
              labelClassName,
            )}
          >
            {selectedMultiModels.length === 1 ? (
              t`1 Model`
            ) : (
              <>
                {selectedMultiModels.length} {t`Models`}
              </>
            )}
          </span>
        )}
      </div>
    </Tooltip>
  );

  if (isMobile) {
    if (useButtonTrigger) {
      return (
        <Button
          aria-label={t`Switch AI model`}
          variant='ghost'
          size={24}
          className={cn('!min-w-0 max-w-full', buttonClassName)}
          onPress={openMobileSheet}
        >
          {triggerInner}
        </Button>
      );
    }
    return (
      <button
        aria-label={t`Switch AI model`}
        type='button'
        className='ring-0 flex min-w-0 max-w-full align-middle'
        onClick={openMobileSheet}
      >
        {triggerInner}
      </button>
    );
  }

  return (
    <Popover
      // HeroUI still exposes the pre-React-19 non-null RefObject signature.
      // The actual DOM ref remains nullable; narrow only at the library edge.
      triggerRef={popoverTriggerRef as PopoverTriggerRef}
      triggerScaleOnOpen={false}
      disableAnimation
      placement='bottom-start'
      shouldCloseOnInteractOutside={element =>
        !popoverTriggerRef.current?.contains(element) &&
        !element.closest('.model-tier-details-popover')
      }
      isOpen={isOpen}
      onOpenChange={open => {
        setIsOpen(open);
        if (open) {
          appController.refreshAgentModelsForSelector();
          logInputboxDisplay('inputbox_switch_model', getTelemetryContext?.() ?? {});
        }
      }}
    >
      <PopoverTrigger>
        {useButtonTrigger ? (
          <Button
            aria-label={t`Switch AI model`}
            variant='ghost'
            size={24}
            className={cn('!min-w-0 max-w-full', buttonClassName)}
          >
            {triggerInner}
          </Button>
        ) : (
          <button
            aria-label={t`Switch AI model`}
            type='button'
            className='ring-0 flex min-w-0 max-w-full align-middle'
          >
            {triggerInner}
          </button>
        )}
      </PopoverTrigger>
      <ModelDropdown
        addedModels={addedModelRows}
        appearance={dropdownAppearance}
        detailsAppearance={dropdownDetailsAppearance}
        detailsInteraction={dropdownDetailsInteraction}
        showChooseModel
        onAddedModelSelect={async modelKey => {
          await handleAddedModelSelect(modelKey);
          setIsOpen(false);
        }}
        onChooseModel={() => {
          setIsOpen(false);
          appController.openSettings({ target: 'models' });
        }}
        onConfigureCustomModel={() => {
          setIsOpen(false);
          appController.openSettings({
            target: 'models',
            modelsTab: 'api-keys',
            modelsAction: 'add-api-key',
          });
        }}
      />
    </Popover>
  );
}

export const AgentModelSelector = observer((props: AgentModelSelectorProps) => {
  const state = useAgentModelSelectorState(props);
  return <AgentModelSelectorView state={state} />;
});

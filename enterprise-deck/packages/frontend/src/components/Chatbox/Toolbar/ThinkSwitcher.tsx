import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { CheckIcon, LightBulbIndividualIcon } from '@verdent/design/icons';
import {
  cn,
  IconButton,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
} from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';

import { appController } from '../../../models/AppController';
import {
  getLegacyReasoningBadgeLabel,
  resolveModelRequestOptions,
} from '../../../utils/modelCapabilityOptions';
import { findPreferredModelByKey } from '../../../utils/modelLookup';
import { getModelIcon, getModelIconByModelId } from '../../../utils/modelIconMapping';
import { motionVariants } from '../../../utils/motionVariants';
import { getTeamApiKeyAgentModels } from '../../../utils/teamApiKeyModels';
import {
  saveModelCapabilitySelection,
  subscribeModelCapabilitySelection,
  type StoredModelCapabilitySelection,
} from '../../../utils/modelCapabilitySelectionStorage';
import {
  getEffectiveReasoningLevels,
  type ReasoningLevel,
} from '../../../utils/thinkLevel';
import {
  detectCapabilitySelectionChange,
  formatEffortLevel,
  getThinkModeFieldsFromCapability,
  getThinkModeFieldsFromSelection,
  type ThinkSetClickField,
} from '../../../utils/thinkModeTelemetry';
import { formatThinkingLevelLabel, ModelThinkingOptions } from '@/components/ModelSelector/ModelThinkingOptions';
import type { ChatboxData } from '../ChatboxData';
import type { InputboxActionTelemetryContext } from '../logChatbox';
import { logInputboxClick, logInputboxDisplay } from '../logChatbox';

export interface ThinkSwitcherProps {
  chatboxData: ChatboxData;
  isCompact?: boolean;
  height?: number;
  useButtonTrigger?: boolean;
  getTelemetryContext?: () => InputboxActionTelemetryContext;
}

export const ThinkSwitcher = observer(
  ({
    chatboxData,
    isCompact = false,
    height,
    useButtonTrigger = false,
    getTelemetryContext,
  }: ThinkSwitcherProps) => {
    useLingui();
    const { mode } = chatboxData;
    const currentThinkLevel = chatboxData.thinkLevel;
    const currentModelKey = mode === 'plan' ? chatboxData.planModel : chatboxData.agentModel;

    const [isOpen, setIsOpen] = useState(false);

    const primaryModelKey = currentModelKey.split(',')[0];
    const currentModel =
      findPreferredModelByKey(
        appController.agentModels ?? [],
        primaryModelKey,
        false,
      ) ??
      findPreferredModelByKey(
        getTeamApiKeyAgentModels(
          appController.teamApiKeyProviders,
          appController.user.currentContext,
        ),
        primaryModelKey,
        false,
      );
    const storedCapabilitySelectionSnapshot = useSyncExternalStore(
      subscribeModelCapabilitySelection,
      () => JSON.stringify(chatboxData.getEffectiveModelCapabilitySelection(primaryModelKey)),
      () => JSON.stringify(chatboxData.getEffectiveModelCapabilitySelection(primaryModelKey)),
    );
    const storedCapabilitySelection = useMemo(
      () =>
        JSON.parse(storedCapabilitySelectionSnapshot) as StoredModelCapabilitySelection,
      [storedCapabilitySelectionSnapshot],
    );
    // Use rawSelection (before eco mode conversion) so that preset-level
    // reasoning options are shown even when eco mode silently converts the
    // selection to a single-model fallback.
    const rawSelection = chatboxData.rawSelection;
    const usesCapabilityOptions =
      rawSelection.type === 'single' && Boolean(currentModel?.effortLevels?.length);
    const capabilityRequestOptions =
      usesCapabilityOptions && currentModel
        ? resolveModelRequestOptions(currentModel, storedCapabilitySelection)
        : undefined;
    const capabilityLabel = capabilityRequestOptions?.thinkingEnabled === false
      ? t`Off`
      : capabilityRequestOptions?.selectedEffortLabel
        ? formatThinkingLevelLabel(capabilityRequestOptions.selectedEffortLabel)
        : undefined;

    const options: ReasoningLevel[] = getEffectiveReasoningLevels(
      rawSelection,
      appController.presetModel.allPresets,
      currentModel,
    );
    const isAutoReasoning =
      currentModel?.autoReasoningEffort === true && rawSelection.type !== 'preset';

    const handleSelect = useCallback(
      (level: number) => {
        if (level !== currentThinkLevel) {
          logInputboxClick('inputbox_switch_effort_level', getTelemetryContext?.() ?? {}, {
            effort_level: formatEffortLevel(options.find(option => option.level === level)?.label),
          });
        }
        logInputboxClick(`inputbox_think_${level}`, getTelemetryContext?.() ?? {});
        chatboxData.setUserConfiged();
        chatboxData.setThinkLevel(level, true);
        setIsOpen(false);
      },
      [
        chatboxData,
        currentThinkLevel,
        options,
        getTelemetryContext,
      ],
    );

    const legacyLabel =
      getLegacyReasoningBadgeLabel(options, currentThinkLevel) ??
      (currentThinkLevel === 0 ? t`No Thinking` : `${t`Level`} ${currentThinkLevel}`);
    const currentLabel = usesCapabilityOptions ? (capabilityLabel ?? t`Off`) : legacyLabel;



    // Header content logic
    const displayModelLabel = currentModel?.label ?? primaryModelKey;
    const DisplayModelIcon = currentModel?.isCustom
      ? getModelIconByModelId(primaryModelKey, currentModel?.icon || 'default')
      : getModelIcon(currentModel?.icon || 'default');
    const showPresetAgentRow = chatboxData.selection.type === 'preset';
    const hasSelectableOptions = usesCapabilityOptions
      ? Boolean(currentModel?.effortLevels?.length)
      : options.length > 0;

    if (!hasSelectableOptions) {
      return null;
    }

    if (!usesCapabilityOptions && isAutoReasoning) {
      return (
        <Tooltip content={t`Thinking effort adapts automatically`} placement='top'>
          <div
            className={cn(
              'flex items-center justify-center gap-1 rounded-[4px] px-1',
              'cursor-default',
            )}
            style={{ height: height ?? 20 }}
          >
            <LightBulbIndividualIcon className='w-3.5 h-3.5 shrink-0 text-black-clear-65-v2' />
            <span className='text-[13px] text-black-clear-65-v2 leading-[20px] whitespace-nowrap'>
              {t`Thinking`}
            </span>
          </div>
        </Tooltip>
      );
    }

    const renderTriggerContent = () => (
      <div className='flex items-center gap-1'>
        <LightBulbIndividualIcon className='w-3.5 h-3.5 shrink-0 text-black-clear-65-v2' />
        {!isCompact && (
          <span className='text-[13px] text-black-clear-65-v2 leading-[20px] whitespace-nowrap'>
            {currentLabel}
          </span>
        )}
      </div>
    );

    return (
      <Popover
        triggerScaleOnOpen={false}
        motionProps={{
          variants: motionVariants.springScale,
        }}
        placement='bottom-start'
        shouldFlip
        isOpen={isOpen}
        onOpenChange={open => {
          setIsOpen(open);
          if (open) {
            logInputboxDisplay('inputbox_think', getTelemetryContext?.() ?? {});
            if (usesCapabilityOptions && currentModel) {
              logInputboxDisplay(
                'inputbox_think_set',
                getTelemetryContext?.() ?? {},
                getThinkModeFieldsFromCapability(capabilityRequestOptions),
              );
            }
          }
        }}
      >
        <PopoverTrigger>
          {useButtonTrigger && isCompact ? (
            <IconButton
              aria-label={t`Thinking level selector`}
              icon={<LightBulbIndividualIcon />}
              size={24}
              isSelected={isOpen}
              tooltip={t`Thinking effort`}
              placement='top'
              className='text-black-clear-65-v2'
            />
          ) : (
            <button
              aria-label={t`Thinking level selector`}
              type='button'
              className='outline-none ring-0'
            >
              <Tooltip
                content={t`Thinking effort`}
                placement='top'
                isDisabled={isOpen}
              >
                <div
                  className={cn(
                    'flex items-center rounded-[4px] px-1 text-black-clear-65-v2 hover:bg-black-clear-4-v2',
                    isCompact ? 'justify-center' : 'justify-start',
                  )}
                  style={{ height: height ?? 20 }}
                >
                  {renderTriggerContent()}
                </div>
              </Tooltip>
            </button>
          )}
        </PopoverTrigger>
        <PopoverContent
          className='popover-dropdown max-h-[480px] overflow-y-auto p-[6px] !min-w-[200px]'
          aria-label={t`Thinking level selection`}
        >
          {usesCapabilityOptions && currentModel ? (
            <div className='w-full'>
              <div className='px-[6px] py-[4px] text-[11px] leading-[16px] text-black-clear-45-v2'>
                <Trans>Thinking effort</Trans>
              </div>
              <ModelThinkingOptions
                model={currentModel}
                storedSelection={storedCapabilitySelection}
                onSelectionChange={selection => {
                  const changedField: ThinkSetClickField | null =
                    detectCapabilitySelectionChange(storedCapabilitySelection, selection);
                  chatboxData.clearRestoredModelCapabilitySelection();
                  chatboxData.setUserConfiged();
                  saveModelCapabilitySelection(primaryModelKey, selection);
                  setIsOpen(false);
                  if (changedField === 'effort_level') {
                    logInputboxClick(
                      'inputbox_switch_effort_level',
                      getTelemetryContext?.() ?? {},
                      { effort_level: getThinkModeFieldsFromSelection(currentModel, selection).effort_level },
                    );
                  }
                  if (changedField) {
                    logInputboxClick(
                      `inputbox_think_set_${changedField}`,
                      getTelemetryContext?.() ?? {},
                      getThinkModeFieldsFromSelection(currentModel, selection),
                    );
                  }
                }}
              />
            </div>
          ) : (
            <>
              <div className='flex flex-col gap-1 mb-1'>
                <div className='px-[6px] h-[16px] mt-1 flex items-center shrink-0'>
                  <span className='text-[11px] text-black-clear-35-v2 leading-none'>
                    <Trans>Thinking effort</Trans>
                  </span>
                </div>
                {showPresetAgentRow && (
                  <div className='px-[6px] flex items-center gap-1.5 shrink-0'>
                    <span className='text-[11px] text-black-clear-35-v2 leading-none shrink-0'>
                      <Trans>Agent</Trans>:
                    </span>
                    <div className='flex items-center gap-1 h-[18px]'>
                      <div className='w-3 h-3 flex items-center justify-center'>
                        <DisplayModelIcon className='w-3 h-3 text-black-clear-100-v2' />
                      </div>
                      <span className='text-[11px] text-black-clear-100-v2 leading-none truncate'>
                        {displayModelLabel}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className='w-full my-1 shrink-0 border-t-[0.5px] border-black-clear-6-v2' />

              <div className='flex flex-col gap-[2px] w-full'>
                {options.map(option => {
                  const isSelected = currentThinkLevel === option.level;
                  const displayLabel =
                    getLegacyReasoningBadgeLabel(options, option.level) ??
                    (option.level === 0 ? t`No Thinking` : `${t`Level`} ${option.level}`);

                  return (
                    <button
                      key={option.level}
                      type='button'
                      aria-label={`${t`Select thinking level:`} ${displayLabel}`}
                      className={cn(
                        'popover-dropdown-item w-full justify-between',
                        isSelected && 'bg-black-clear-4-v2',
                      )}
                      onClick={() => handleSelect(option.level)}
                    >
                      <span className='text-xs text-black-clear-100-v2'>{displayLabel}</span>
                      {isSelected && (
                        <CheckIcon className='w-3.5 h-3.5 text-black-clear-100-v2' />
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </PopoverContent>
      </Popover>
    );
  },
);

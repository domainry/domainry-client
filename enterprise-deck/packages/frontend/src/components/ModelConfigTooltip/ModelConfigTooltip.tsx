import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  ArrowRightIcon,
  BalanceIcon,
  CheckIcon,
  LightBulbIndividualIcon,
  SetUpFloatIcon,
} from '@verdent/design/icons';
import { cn, Popover, PopoverContent, PopoverTrigger, Tooltip } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import type { FC } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { ChatboxData } from '@/components/Chatbox/ChatboxData';
import {
  ModelSelectorDropdown,
  useModelSelector,
} from '@/components/ModelSelector';
import { appController } from '@/models/AppController';
import { findPreferredModelByKey, getMergedAgentModels } from '@/utils/modelLookup';
import { getModelIcon } from '@/utils/modelIconMapping';
import { motionVariants } from '@/utils/motionVariants';
import { getReasoningLevels } from '@/utils/thinkLevel';

export interface ModelConfigTooltipProps {
  chatboxData: ChatboxData;
  title?: string;
  showSettingsIcon?: boolean;
  onSubPopoverOpenChange?: (isOpen: boolean) => void;
}

export const ModelConfigTooltip: FC<ModelConfigTooltipProps> = observer(
  ({ chatboxData, title, showSettingsIcon = false, onSubPopoverOpenChange }) => {
    useLingui();

    const {
      isOpen,
      setIsOpen,
      selectedIndex,
      setSelectedIndex,
      presetOptions,
      singleModelOptions,
      modelsByVendor,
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
    });

    const currentModelKey = chatboxData.agentModel;
    const currentThinkLevel = chatboxData.thinkLevel;
    const selection = chatboxData.selection;

    const agentModelsRaw = appController.agentModels || [];
    const agentModelSettingsRaw = appController.settings?.agentModels ?? [];
    const allModels = useMemo(
      () => getMergedAgentModels(agentModelsRaw, agentModelSettingsRaw),
      [agentModelsRaw, agentModelSettingsRaw],
    );

    const currentModel = findPreferredModelByKey(
      allModels,
      currentModelKey,
      false,
    );

    const isPreset = selection.type === 'preset';
    const preset = isPreset
      ? appController.presetModel.allPresets.find(p => p.id === selection.id)
      : null;

    const isMulti =
      isPreset && preset ? preset.planModel.split(',').filter(Boolean).length > 1 : false;

    const localPresetOptions = useMemo(
      () => presetOptions.map(option => ({ ...option })),
      [presetOptions],
    );

    const displayName = isPreset
      ? (preset?.name ?? selection.id)
      : (currentModel?.label ?? currentModelKey);

    const reasoningLevels = getReasoningLevels(currentModel);
    const isAutoReasoning = currentModel?.autoReasoningEffort === true;
    const currentOption = reasoningLevels.find(opt => opt.level === currentThinkLevel);
    const thinkLabel =
      currentOption?.label ||
      (currentThinkLevel === 0 ? t`Off` : `${t`Level`} ${currentThinkLevel}`);

    const displayTitle = title ?? t`Agent Model`;

    const handleSettingsClick = () => {
      appController.openSettings('models');
    };

    const [isThinkPopoverOpen, setIsThinkPopoverOpen] = useState(false);

    // Notify parent when any sub-popover state changes
    useEffect(() => {
      const hasOpenPopover = isOpen || isThinkPopoverOpen;
      onSubPopoverOpenChange?.(hasOpenPopover);
    }, [isOpen, isThinkPopoverOpen, onSubPopoverOpenChange]);

    const handleThinkSelect = useCallback(
      (level: number) => {
        chatboxData.setUserConfiged();
        chatboxData.setThinkLevel(level, true);
        setIsThinkPopoverOpen(false);
      },
      [chatboxData],
    );

    const handleThinkPopoverOpenChange = (open: boolean) => {
      setIsThinkPopoverOpen(open);
    };

    const handlePopoverOpenChange = (open: boolean) => {
      setIsOpen(open);
    };

    const renderModelIcon = () => {
      if (isPreset) {
        return <BalanceIcon className='w-[14px] h-[14px] text-black-clear-100-v2' />;
      }
      const IconComponent = getModelIcon(currentModel?.icon || 'default');
      return <IconComponent className='w-[14px] h-[14px] text-black-clear-100-v2' />;
    };

    return (
      <div className='flex w-[200px] flex-col gap-[2px]'>
        <div className='flex h-[24px] items-center gap-[10px] px-[6px] py-[4px]'>
          <span className='flex-1 text-[11px] leading-[16px] text-black-clear-45-v2'>
            {displayTitle}
          </span>
          {showSettingsIcon && (
            <button
              type='button'
              onClick={handleSettingsClick}
              className='flex items-center justify-center w-[12px] h-[12px] text-black-clear-45-v2 hover:text-black-clear-85-v2 transition-colors'
            >
              <SetUpFloatIcon className='w-full h-full' />
            </button>
          )}
        </div>

        <Popover
          triggerScaleOnOpen={false}
          motionProps={{
            variants: motionVariants.springScale,
          }}
          placement='right-start'
          isOpen={isOpen}
          onOpenChange={handlePopoverOpenChange}
        >
          <PopoverTrigger>
            <button
              type='button'
              className='flex h-[30px] w-full items-center gap-[4px] rounded-[8px] px-[6px] py-[3px] transition-colors hover:bg-black-clear-4-v2'
            >
              {renderModelIcon()}
              <span className='flex-1 min-w-0 flex items-center gap-[4px]'>
                <span className='text-[12px] leading-[18px] text-black-clear-85-v2 truncate'>
                  {displayName}
                </span>
                {isPreset && isMulti && (
                  <span className='text-[12px] leading-[18px] text-black-clear-45-v2 shrink-0'>
                    <Trans>multi-model</Trans>
                  </span>
                )}
              </span>
              <ArrowRightIcon className='w-[14px] h-[14px] text-black-clear-100-v2 shrink-0' />
            </button>
          </PopoverTrigger>
          <ModelSelectorDropdown
            presetOptions={localPresetOptions}
            singleModelOptions={singleModelOptions}
            modelsByVendor={modelsByVendor}
            currentSelection={selection}
            selectedIndex={selectedIndex}
            setSelectedIndex={setSelectedIndex}
            handlePresetSelect={handlePresetSelect}
            handleSingleModelSelect={handleSingleModelSelect}
            mouseLockRef={mouseLockRef}
            itemRefs={itemRefs}
            containerRef={containerRef}
            setIsOpen={setIsOpen}
            allModels={allModels}
            multiModel={multiModel}
            onMultiModelChange={setMultiModel}
            selectedMultiModels={selectedMultiModels}
            onToggleMultiModel={toggleMultiModelSelection}





          />
        </Popover>

        {reasoningLevels.length > 0 &&
          (isAutoReasoning ? (
            <Tooltip content={t`Thinking effort adapts automatically`} placement='right'>
              <div className='flex h-[30px] w-full cursor-default items-center gap-[4px] rounded-[8px] px-[6px] py-[3px] text-black-clear-85-v2'>
                <LightBulbIndividualIcon className='w-[14px] h-[14px] opacity-90' />
                <span className='flex-1 text-left text-[12px] leading-[18px]'>
                  {thinkLabel}
                </span>
              </div>
            </Tooltip>
          ) : (
            <Popover
              triggerScaleOnOpen={false}
              motionProps={{
                variants: motionVariants.springScale,
              }}
              placement='right-start'
              isOpen={isThinkPopoverOpen}
              onOpenChange={handleThinkPopoverOpenChange}
            >
              <PopoverTrigger>
                <button
                  type='button'
                  className='flex h-[30px] w-full items-center gap-[4px] rounded-[8px] px-[6px] py-[3px] text-black-clear-85-v2 transition-colors hover:bg-black-clear-4-v2'
                >
                  <LightBulbIndividualIcon className='w-[14px] h-[14px] opacity-90' />
                  <span className='flex-1 text-left text-[12px] leading-[18px]'>
                    {thinkLabel}
                  </span>
                  <ArrowRightIcon className='w-[14px] h-[14px] text-black-clear-100-v2' />
                </button>
              </PopoverTrigger>
              <PopoverContent className='popover-dropdown p-[6px]'>
                <div className='flex flex-col gap-[2px] w-full'>
                  <div className='px-[6px] py-[4px]'>
                    <span className='text-[11px] leading-[16px] text-black-clear-45-v2'>
                      <Trans>Thinking effort</Trans>
                    </span>
                  </div>
                  {reasoningLevels.map(option => {
                    const isSelected = currentThinkLevel === option.level;
                    const displayLabel =
                      option.label || (option.level === 0 ? t`Off` : `${t`Level`} ${option.level}`);

                    return (
                      <button
                        key={option.level}
                        type='button'
                        className={cn(
                          'flex h-[30px] w-full items-center gap-[4px] rounded-[8px] px-[6px] py-[3px] transition-colors hover:bg-black-clear-4-v2',
                          isSelected && 'bg-black-clear-4-v2',
                        )}
                        onClick={() => handleThinkSelect(option.level)}
                      >
                        <span className='flex-1 text-[12px] leading-[18px] text-black-clear-85-v2 text-left'>
                          {displayLabel}
                        </span>
                        {isSelected && (
                          <CheckIcon className='w-[14px] h-[14px] text-black-clear-100-v2' />
                        )}
                      </button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>
          ))}
      </div>
    );
  },
);

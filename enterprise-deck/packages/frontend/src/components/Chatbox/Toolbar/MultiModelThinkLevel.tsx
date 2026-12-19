import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { ArrowDownAIcon, CheckIcon, LightBulbIndividualIcon } from '@verdent/design/icons';
import { cn, Popover, PopoverContent, PopoverTrigger, Tooltip } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useCallback, useState } from 'react';

import { appController } from '../../../models/AppController';
import { findPreferredModelByKey } from '../../../utils/modelLookup';
import { getTeamApiKeyAgentModels } from '../../../utils/teamApiKeyModels';
import { getModelIcon } from '../../../utils/modelIconMapping';
import { motionVariants } from '../../../utils/motionVariants';
import { getReasoningLevels } from '../../../utils/thinkLevel';
import { ChatboxData } from '../ChatboxData';
import type { InputboxActionTelemetryContext } from '../logChatbox';
import { logInputboxClick, logInputboxDisplay } from '../logChatbox';

interface MultiModelThinkLevelProps {
  chatboxData: ChatboxData;
  isCompact?: boolean;
  height?: number;
  getTelemetryContext?: () => InputboxActionTelemetryContext;
}

interface ModelThinkRowProps {
  modelKey: string;
  chatboxData: ChatboxData;
  getTelemetryContext?: () => InputboxActionTelemetryContext;
}

const THINK_OFF_LEVEL = 0;

const ModelThinkRow = observer(({ modelKey, chatboxData, getTelemetryContext }: ModelThinkRowProps) => {
  useLingui();
  const [subOpen, setSubOpen] = useState(false);

  const model =
    findPreferredModelByKey(
      appController.agentModels ?? [],
      modelKey,
      false,
    ) ??
    findPreferredModelByKey(
      getTeamApiKeyAgentModels(
        appController.teamApiKeyProviders,
        appController.user.currentContext,
      ),
      modelKey,
      false,
    );
  const modelLabel = model?.label ?? modelKey;
  const modelIcon = model?.icon || 'default';
  const ModelIcon = getModelIcon(modelIcon);

  const levels = getReasoningLevels(model);
  const currentLevel = chatboxData.getMultiModelThinkLevel(modelKey);
  const currentOption = levels.find(l => l.level === currentLevel);
  const currentLabel =
    currentOption?.label ??
    (currentLevel === THINK_OFF_LEVEL ? t`Think Off` : `${t`Level`} ${currentLevel}`);

  const handleSelect = useCallback(
    (level: number) => {
      logInputboxClick(`inputbox_think_${level}`, getTelemetryContext?.() ?? {});
      chatboxData.setMultiModelThinkLevel(modelKey, level);
      setSubOpen(false);
    },
    [chatboxData, modelKey, getTelemetryContext],
  );

  if (levels.length === 0) {
    return (
      <div className='flex items-center gap-1 h-[24px] px-[6px] py-[3px] rounded-[4px] w-full'>
        <ModelIcon className='w-[14px] h-[14px] shrink-0' />
        <span className='flex-1 text-[12px] leading-[18px] text-black-clear-85-v2 truncate'>
          {modelLabel}
        </span>
      </div>
    );
  }

  return (
    <Popover
      triggerScaleOnOpen={false}
      motionProps={{ variants: motionVariants.springScale }}
      placement='right-start'
      isOpen={subOpen}
      onOpenChange={setSubOpen}
    >
      <PopoverTrigger>
        <button
          type='button'
          className={cn(
            'flex items-center gap-1 h-[24px] px-[6px] py-[3px] rounded-[4px] w-full hover:bg-black-clear-6-v2',
            subOpen && 'bg-black-clear-6-v2',
          )}
        >
          <ModelIcon className='w-[14px] h-[14px] shrink-0' />
          <span className='flex-1 text-[12px] leading-[18px] text-black-clear-85-v2 truncate text-left'>
            {modelLabel}
          </span>
          <span className='text-[10px] leading-[16px] text-black-clear-45-v2 shrink-0 pl-[16px]'>
            {currentLabel}
          </span>
          <ArrowDownAIcon
            className={cn('w-[14px] h-[14px] shrink-0 text-black-clear-45-v2 -rotate-90')}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className='popover-dropdown p-[6px] !min-w-[200px]'
        aria-label={`${t`Think level for`} ${modelLabel}`}
      >
        <div className='flex flex-col gap-[2px] w-full'>
          {levels.map(option => {
            const isSelected = currentLevel === option.level;
            const displayLabel =
              option.label ??
              (option.level === THINK_OFF_LEVEL ? t`Think Off` : `${t`Level`} ${option.level}`);

            return (
              <button
                key={option.level}
                type='button'
                className={cn(
                  'popover-dropdown-item w-full justify-between',
                  isSelected && 'bg-black-clear-6-v2',
                )}
                onClick={() => handleSelect(option.level)}
              >
                <span className='text-[10px] leading-[16px] text-black-clear-85-v2'>
                  {displayLabel}
                </span>
                {isSelected && <CheckIcon className='w-3.5 h-3.5 text-black-clear-100-v2' />}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
});

export const MultiModelThinkLevel = observer(
  ({ chatboxData, isCompact = false, height, getTelemetryContext }: MultiModelThinkLevelProps) => {
    useLingui();
    const [isOpen, setIsOpen] = useState(false);
    const [isTooltipOpen, setIsTooltipOpen] = useState(false);

    const { selectedMultiModels } = chatboxData;

    const hasAnyThinkOn = selectedMultiModels.some(key => {
      const level = chatboxData.getMultiModelThinkLevel(key);
      return level !== THINK_OFF_LEVEL;
    });

    return (
      <Popover
        triggerScaleOnOpen={false}
        motionProps={{ variants: motionVariants.springScale }}
        placement='top'
        isOpen={isOpen}
        onOpenChange={open => {
          setIsOpen(open);
          if (open) {
            setIsTooltipOpen(false);
            logInputboxDisplay('inputbox_think', getTelemetryContext?.() ?? {});
          }
        }}
      >
        <PopoverTrigger>
          <button
            aria-label={t`Multi-model thinking level`}
            type='button'
            className='outline-none ring-0'
            onMouseEnter={() => !isOpen && setIsTooltipOpen(true)}
            onMouseLeave={() => setIsTooltipOpen(false)}
          >
            <Tooltip
              content={t`Think Level`}
              placement='top'
              isOpen={isTooltipOpen && !isOpen}
              onOpenChange={setIsTooltipOpen}
            >
              <div
                className={cn(
                  'flex items-center justify-center rounded-[4px] border gap-1 px-1 bg-black-clear-4-v2 border-black-clear-4-v2 text-black-clear-65-v2 hover:bg-black-clear-6-v2',
                  isCompact && !height && 'w-5 px-0',
                  isCompact && height && 'px-0',
                )}
                style={{ height: height ?? 20, ...(isCompact && height ? { width: height } : {}) }}
              >
                <LightBulbIndividualIcon
                  className={cn(
                    'w-3 h-3',
                    hasAnyThinkOn ? 'text-[#0cba8c]' : 'text-black-clear-65-v2',
                  )}
                />
              </div>
            </Tooltip>
          </button>
        </PopoverTrigger>
        <PopoverContent
          className='popover-dropdown p-[6px] !min-w-[200px]'
          aria-label={t`Multi-model think level selection`}
        >
          <div className='flex flex-col gap-[2px] w-full'>
            <div className='px-[6px] h-[24px] flex items-center'>
              <span className='text-[11px] text-black-clear-45-v2 leading-[16px]'>
                <Trans>Think Level</Trans>
              </span>
            </div>
            {selectedMultiModels.map(modelKey => (
              <ModelThinkRow
                key={modelKey}
                modelKey={modelKey}
                chatboxData={chatboxData}
                getTelemetryContext={getTelemetryContext}
              />
            ))}
          </div>
        </PopoverContent>
      </Popover>
    );
  },
);

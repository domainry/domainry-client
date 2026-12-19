import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Switch } from '@verdent/design';
import { AgentModelIcon } from '@verdent/main/types';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';

import { toastController } from '@/components/Toast';
import { appController } from '../../models/AppController';

interface ModelOption {
  modelKey: string;
  thinkLevel: number;
  label: string;
  subLabel: string;
  icon: AgentModelIcon;
}

export const ChatSection = observer(() => {
  useLingui();
  const currentCodeReviewModel = appController.settings?.codeReviewModel || 'gpt-5';
  const currentCodeReviewThinkLevel = appController.settings?.codeReviewThinkLevel ?? 2; // 2 low packages/main/src/services/Configuration/defaultConfig.ts

  const [isCodeReviewSelectorOpen, setIsCodeReviewSelectorOpen] = useState(false);

  const visibleModels = (appController.agentModels || []).filter(model => {
    if (model.enabled === false) return false;
    if (model.isEcoModel) return false;
    return true;
  });

  const agentModelOptions: ModelOption[] = useMemo(() => {
    const result: ModelOption[] = [];
    visibleModels.forEach(model => {
      if (model.supportsReasoningEffort && model.reasoningLevels) {
        model.reasoningLevels.forEach(levelConfig => {
          result.push({
            modelKey: model.key,
            thinkLevel: levelConfig.level,
            label: model.label,
            subLabel: levelConfig.label,
            icon: model.icon,
          });
        });
      } else {
        result.push({
          modelKey: model.key,
          thinkLevel: 0,
          label: model.label,
          subLabel: '',
          icon: model.icon,
        });
      }
    });
    return result;
  }, [visibleModels]);

  const currentCodeReviewOption =
    agentModelOptions.find(
      opt =>
        opt.modelKey === currentCodeReviewModel && opt.thinkLevel === currentCodeReviewThinkLevel,
    ) || agentModelOptions[0];

  const handleCodeReviewModelChange = async (option: ModelOption) => {
    try {
      await appController.updateSettings({
        codeReviewModel: option.modelKey,
        codeReviewThinkLevel: option.thinkLevel,
      });
      setIsCodeReviewSelectorOpen(false);
    } catch (error) {
      toastController.error({
        title: t`Failed to save code review model setting`,
        description: error instanceof Error ? error.message : t`Something went wrong`,
      });
    }
  };
  const handleAutoGenerateCodeReviewChange = async (value: boolean) => {
    try {
      await appController.updateSettings({ autoGenerateCodeReview: value });
    } catch (error) {
      toastController.error({
        title: t`Failed to save auto-generate code review setting`,
        description: error instanceof Error ? error.message : t`Something went wrong`,
      });
    }
  };

  const handleNotificationSystemEnabledChange = async (value: boolean) => {
    try {
      await appController.updateSettings({ notificationSystemEnabled: value });
    } catch (error) {
      toastController.error({
        title: t`Failed to save system notification setting`,
        description: error instanceof Error ? error.message : t`Something went wrong`,
      });
    }
  };

  const handleNotificationInAppEnabledChange = async (value: boolean) => {
    try {
      await appController.updateSettings({ notificationInAppEnabled: value });
    } catch (error) {
      toastController.error({
        title: t`Failed to save in-app notification setting`,
        description: error instanceof Error ? error.message : t`Something went wrong`,
      });
    }
  };

  return (
    <div className='space-y-6'>
      <div className='space-y-4'>
        {/* TODO: Temporarily disabled auto code review feature
        <div className='flex items-center justify-between py-2'>
          <div className='flex-1'>
            <h4 className='text-sm font-medium text-foreground'>
              <Trans>Auto-generate code review</Trans>
            </h4>
            <p className='text-xs font-normal leading-4 text-clear-600'>
              <Trans>Automatically generate code review analysis after assistant messages</Trans>
            </p>
          </div>
          <Switch
            isSelected={appController.settings?.autoGenerateCodeReview ?? false}
            onValueChange={handleAutoGenerateCodeReviewChange}
            size='sm'
            color='success'
          />
        </div>
        */}

        {/* TODO: Temporarily disabled code review model selection
        <div className='flex items-center justify-between py-2'>
          <div className='flex-1'>
            <h4 className='text-sm font-medium text-foreground'>
              <Trans>Code review model</Trans>
            </h4>
            <p className='text-xs font-normal leading-4 text-clear-600'>
              <Trans>Choose the AI model for code review generation</Trans>
            </p>
          </div>
          <Popover
            triggerScaleOnOpen={false}
            motionProps={{
              variants: motionVariants.springScale,
            }}
            placement='bottom-end'
            isOpen={isCodeReviewSelectorOpen}
            onOpenChange={open => setIsCodeReviewSelectorOpen(open)}
          >
            <PopoverTrigger>
              <button aria-label={t`Select code review model`} type='button'>
                <div
                  className={cn(
                    'flex items-center justify-center h-8 gap-1 text-xs text-clear-700 outline-none border border-clear-100 hover:bg-clear-100 rounded-full px-2 min-w-[200px]',
                  )}
                >
                  {(() => {
                    const IconComponent = getModelIcon(currentCodeReviewOption.icon);
                    return <IconComponent className='w-[14px] h-[14px]' />;
                  })()}
                  <div className='truncate'>{currentCodeReviewOption.label}</div>
                  {currentCodeReviewOption.subLabel && (
                    <div className='text-clear-600 truncate'>
                      {currentCodeReviewOption.subLabel}
                    </div>
                  )}
                  <ChevronDownIcon className='w-3 h-3 text-clear-600' />
                </div>
              </button>
            </PopoverTrigger>
            <PopoverContent className='popover-dropdown'>
              <OverlayScroll
                mode='thin'
                options={{ overflow: { y: 'scroll', x: 'hidden' } }}
                className='max-h-[400px]'
              >
                {agentModelOptions.map((option, index) => {
                  const OptionIcon = getModelIcon(option.icon);
                  const isSelected =
                    option.modelKey === currentCodeReviewModel &&
                    option.thinkLevel === currentCodeReviewThinkLevel;
                  const prevOption = agentModelOptions[index - 1];
                  const showDivider = index > 0 && prevOption.modelKey !== option.modelKey;
                  return (
                    <Fragment key={`${option.modelKey}-${option.thinkLevel}-${index}`}>
                      {showDivider && (
                        <div key={`divider-${index}`} className='w-full h-px bg-clear-100 m-1' />
                      )}
                      <button
                        type='button'
                        aria-label={`${t`Select:`} ${option.label}`}
                        className='popover-dropdown-item min-w-[100px] justify-between'
                        onClick={() => handleCodeReviewModelChange(option)}
                      >
                        <div className='flex items-center gap-1'>
                          <OptionIcon className='w-[14px] h-[14px]' />
                          <div className='truncate'>{option.label}</div>
                          <div className='truncate text-clear-600'>{option.subLabel}</div>
                        </div>
                        <CheckIcon
                          className={cn(
                            'w-3 h-3 text-clear-900 ml-2',
                            isSelected ? 'opacity-100' : 'opacity-0',
                          )}
                        />
                      </button>
                    </Fragment>
                  );
                })}
              </OverlayScroll>
            </PopoverContent>
          </Popover>
        </div>
        */}
      </div>

      <div className='space-y-4'>
        <h3 className='text-sm font-semibold text-foreground'>
          <Trans>Task completion notifications</Trans>
        </h3>

        <div className='flex items-center justify-between py-2'>
          <div className='flex-1'>
            <h4 className='text-sm font-medium text-foreground'>
              <Trans>System notification</Trans>
            </h4>
            <p className='text-xs font-normal leading-4 text-clear-600'>
              <Trans>Show system notification when task is finished</Trans>
            </p>
          </div>
          <Switch
            isSelected={appController.settings?.notificationSystemEnabled ?? false}
            onValueChange={handleNotificationSystemEnabledChange}
            size='sm'
            color='success'
          />
        </div>

        <div className='flex items-center justify-between py-2'>
          <div className='flex-1'>
            <h4 className='text-sm font-medium text-foreground'>
              <Trans>In-app notification</Trans>
            </h4>
            <p className='text-xs font-normal leading-4 text-clear-600'>
              <Trans>Show in-app notification when task is finished</Trans>
            </p>
          </div>
          <Switch
            isSelected={appController.settings?.notificationInAppEnabled ?? false}
            onValueChange={handleNotificationInAppEnabledChange}
            size='sm'
            color='success'
          />
        </div>
      </div>
    </div>
  );
});

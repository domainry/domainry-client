import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  ArrowDownAIcon,
  ArrowUpAIcon,
  ClosureIcon,
  NotSelectedIcon,
  SelectedOkIcon,
  WarnFillingIcon,
} from '@verdent/design/icons';
import {
  cn,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Switch,
  Tooltip,
} from '@verdent/design/v2';
import { AgentModel } from '@verdent/main/types';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useRef, useState } from 'react';

import { appController } from '../../models/AppController';
import { getByokProviderLabel } from '../../utils/byokProviderLabel';
import { getModelIcon, getModelIconByModelId } from '../../utils/modelIconMapping';
import {
  findPreferredModelByKey,
  getDisplayAgentModels,
  getMergedAgentModels,
} from '../../utils/modelLookup';
import { BuiltinSubagentBadge } from '../Subagent';
import { toastController } from '../Toast/ToastController';
import { SettingsGroup } from './SettingsComponents';
import { SettingsRulesEditor } from './SettingsRulesEditor';

const MAX_REVIEW_MODELS = 3;
const MIN_REVIEW_MODELS = 1;

const compareModelsWithEcoFirst = (
  a: { key: string; isCustom?: boolean },
  b: { key: string; isCustom?: boolean },
) => {
  const aIsEco = 'isEcoModel' in a && a.isEcoModel === true;
  const bIsEco = 'isEcoModel' in b && b.isEcoModel === true;
  if (aIsEco && !bIsEco) return -1;
  if (!aIsEco && bIsEco) return 1;
  if (a.isCustom && !b.isCustom) return -1;
  if (!a.isCustom && b.isCustom) return 1;
  return 0;
};

const getMergedReviewerModels = () =>
  getMergedAgentModels(appController.agentModels || [], appController.settings?.agentModels ?? []);

const getVisibleReviewerModels = (
  allModels: AgentModel[],
  byokEnabled: boolean,
  ecoAccessEnabled: boolean,
  ecoModeEnabled: boolean,
) => {
  return getDisplayAgentModels(allModels, ecoModeEnabled)
    .filter(model => model.enabled !== false)
    .filter(model => !model.isCustom || byokEnabled)
    .filter(model => {

      return model.isEcoModel !== true;
    })
    .sort(compareModelsWithEcoFirst);
};

const getStandardReviewerModels = (allModels: AgentModel[], byokEnabled: boolean) => {
  return getDisplayAgentModels(allModels, false)
    .filter(model => model.enabled !== false)
    .filter(model => !model.isCustom || byokEnabled)
    .filter(model => model.isEcoModel !== true)
    .sort(compareModelsWithEcoFirst);
};

const normalizeReviewerUserModels = (
  currentModels: string[],
  candidateKeys: string[],
): string[] => {
  const nextModels = currentModels.filter(key => candidateKeys.includes(key));
  const targetCount = Math.min(
    Math.max(currentModels.length, MIN_REVIEW_MODELS),
    MAX_REVIEW_MODELS,
    candidateKeys.length,
  );

  for (const key of candidateKeys) {
    if (nextModels.length >= targetCount) break;
    if (!nextModels.includes(key)) {
      nextModels.push(key);
    }
  }

  return nextModels;
};

interface ModelTagProps {
  modelKey: string;
  removable?: boolean;
  onRemove?: () => void;
  idPrefix?: string;
  dimmed?: boolean;
}

const ReviewModelTag = ({
  modelKey,
  removable,
  onRemove,
  idPrefix = '',
  dimmed,
}: ModelTagProps) => {
  const allModels = getMergedReviewerModels();
  const model = findPreferredModelByKey(allModels, modelKey, false);
  const label = model?.label || modelKey;
  const context = model?.contextWindow ? `context:${model.contextWindow}` : '';
  const Icon = model?.isCustom
    ? getModelIconByModelId(model.key, model.icon)
    : getModelIcon(model?.icon || 'default');
  const isInvalid = model?.isCustom && model?.status === 'invalid';
  const isEcoModel = model?.isEcoModel === true;
  const isLimitFree = model?.isLimitFree === true;
  const providerLabel = model?.isCustom
    ? (getByokProviderLabel(model.providerType) ?? 'Custom')
    : undefined;

  return (
    <div
      className={cn(
        'flex items-center gap-1 border-[0.5px] border-black-clear-8-v2 rounded-[6px] px-1 py-0.5',
        isInvalid && 'opacity-50',
        dimmed && 'opacity-40',
      )}
    >
      <Icon className='w-3.5 h-3.5 flex-shrink-0' />
      <span className='text-[13px] leading-5 text-black-clear-85-v2'>{label}</span>
      {isEcoModel && (
        <span className='inline-flex h-[15px] shrink-0 items-center justify-center rounded-[2px] bg-black-clear-4-v2 px-[4px] text-[10px] font-medium leading-[15px] text-black-clear-35-v2 whitespace-nowrap'>
          <Trans>Eco</Trans>
        </span>
      )}
      {isLimitFree && (
        <span className='inline-flex h-[15px] shrink-0 items-center justify-center rounded-[2px] bg-black-clear-4-v2 px-[4px] text-[10px] font-medium leading-[15px] text-black-clear-35-v2 whitespace-nowrap'>
          <Trans>Free</Trans>
        </span>
      )}
      {providerLabel && (
        <span className='inline-flex h-[15px] shrink-0 items-center justify-center rounded-[2px] bg-black-clear-4-v2 px-[4px] text-[10px] font-medium leading-[15px] text-black-clear-35-v2 whitespace-nowrap'>
          {providerLabel}
        </span>
      )}
      {context && <span className='text-[13px] leading-5 text-black-clear-45-v2'>{context}</span>}
      {isInvalid && <WarnFillingIcon className='w-3.5 h-3.5 text-[#e5484d] flex-shrink-0' />}
      {removable && (
        <button
          type='button'
          className='flex items-center justify-center w-3 h-3 flex-shrink-0'
          onClick={e => {
            e.stopPropagation();
            onRemove?.();
          }}
         data-testid={`${idPrefix}reviewer-section-button-${modelKey}`}>
          <ClosureIcon size={12} className='text-black-clear-100-v2' />
        </button>
      )}
    </div>
  );
};

const LocalReviewRules = observer(() => {
  useLingui();
  const [rules, setRules] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    window.praxisReview!.rules().then(value => {
      if (active) setRules(value);
    }).catch(error => {
      if (active) {
        setFailed(true);
        toastController.error({ title: t`Review rules`, error });
      }
    });
    return () => { active = false; };
  }, []);
  return (
    <div className='flex flex-col gap-6 pb-5'>
      <SettingsGroup title={<Trans>Review mode</Trans>}>
        <div className='flex items-center rounded-[12px] border-[0.5px] border-black-clear-8-v2 px-4 py-3 text-sm'>
          <Trans>Follow Agent model</Trans>
        </div>
      </SettingsGroup>
      <SettingsGroup title={<Trans>Review rules</Trans>}>
        {rules !== undefined && (
          <SettingsRulesEditor value={rules} onChange={value => {
            if (value === rules) return;
            setRules(value);
            window.praxisReview!.rules(value).then(() => setFailed(false)).catch(error => {
              setFailed(true);
              toastController.error({ title: t`Review rules`, error });
            });
          }} />
        )}
        {failed && <span role="alert" className="text-sm text-red-600">审查规则未同步，请重新打开设置。</span>}
      </SettingsGroup>
    </div>
  );
});

export const ReviewerSection = observer(() =>
  window.praxisReview?.available() ? <LocalReviewRules /> : <ReviewerSettings />
);

const ReviewerSettings = observer(() => {
  useLingui();
  const reviewerConfig = appController.reviewerConfig;
  const defaultModels = Array.isArray(reviewerConfig?.defaultModels)
    ? reviewerConfig.defaultModels
    : [];
  const userModels = Array.isArray(reviewerConfig?.userModels) ? reviewerConfig.userModels : [];
  const multiModel = reviewerConfig?.multiModel ?? true;
  const useDefault = reviewerConfig?.useDefault ?? true;
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const modelListRef = useRef<HTMLDivElement>(null);
  const firstSelectedModelRef = useRef<HTMLDivElement>(null);
  const hasScrolledToSelectedRef = useRef(false);
  const [containerWidth, setContainerWidth] = useState<number>(0);
  const previousStandardUserModelsRef = useRef<string[] | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const allModels = getMergedReviewerModels();
  const byokEnabled = appController.user.canUseByok;
  const ecoAccessEnabled = false;
  const ecoModeEnabled = false;
  const availableModels = getVisibleReviewerModels(
    allModels,
    byokEnabled,
    ecoAccessEnabled,
    ecoModeEnabled,
  );
  const standardModels = getStandardReviewerModels(allModels, byokEnabled);
  const allModelKeys = new Set(allModels.map(m => m.key));
  const hasRetiredModel = userModels.some(key => !allModelKeys.has(key));
  const firstSelectedModelKey = availableModels.find(model =>
    userModels.includes(model.key),
  )?.key;

  /** Scroll the dropdown to the first selected model once per popover open. */
  useEffect(() => {
    if (!isPopoverOpen) {
      hasScrolledToSelectedRef.current = false;
      return;
    }
    if (hasScrolledToSelectedRef.current) return;
    const raf = requestAnimationFrame(() => {
      const list = modelListRef.current;
      const target = firstSelectedModelRef.current;
      if (!list || !target) return;
      hasScrolledToSelectedRef.current = true;
      const delta = target.getBoundingClientRect().top - list.getBoundingClientRect().top;
      list.scrollTop = Math.max(0, list.scrollTop + delta);
    });
    return () => cancelAnimationFrame(raf);
  }, [isPopoverOpen, firstSelectedModelKey]);
  const handleMultiModelChange = async (value: boolean) => {
    await appController.updateReviewerConfig({ multiModel: value });
  };

  const handleUseDefaultChange = async (value: boolean) => {
    await appController.updateReviewerConfig({ useDefault: value });
  };

  const handleRemoveModel = async (modelKey: string) => {
    const isRetired = !allModelKeys.has(modelKey);
    if (userModels.length <= 1 && !isRetired) return;
    const newUserModels = userModels.filter(k => k !== modelKey);
    await appController.updateReviewerConfig({ userModels: newUserModels });
  };

  const handleToggleModel = async (modelKey: string) => {
    let newUserModels: string[];
    if (userModels.includes(modelKey)) {
      if (userModels.length === 1) return;
      newUserModels = userModels.filter(k => k !== modelKey);
    } else {
      if (userModels.length >= MAX_REVIEW_MODELS) return;
      newUserModels = [...userModels, modelKey];
    }
    await appController.updateReviewerConfig({ userModels: newUserModels });
  };

  const handleRulesChange = useCallback((value: string | undefined) => {
    const newRules = value || '';
    appController.reviewRules = newRules;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      appController.saveReviewRules(newRules);
    }, 500);
  }, []);

  return (
    <div className='flex flex-col gap-6 pb-5'>
      <SettingsGroup title={<Trans>Review mode</Trans>}>
        <div className='flex flex-col rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white dark:bg-black-clear-4-v2'>
        {/* Multi-model toggle row */}
        <div className='flex items-center justify-between gap-3 px-5 py-3'>
          <div className='flex flex-col gap-0.5'>
            <p className='text-sm font-semibold leading-[22px] text-black-clear-85-v2'>
              <Trans>Multi-Model Reviewer</Trans>
            </p>
            <p className='text-xs leading-[18px] text-black-clear-45-v2'>
              <Trans>Cross-review with multiple models to reduce single-model blind spots</Trans>
            </p>
          </div>
          <Switch size='sm' isSelected={multiModel} onValueChange={handleMultiModelChange} />
        </div>
        </div>
      </SettingsGroup>

      <SettingsGroup title={<Trans>Model settings</Trans>}>
        <div className='flex flex-col rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white dark:bg-black-clear-4-v2'>
        {/* Default option */}
        <div
          className='flex items-start gap-2 px-5 py-3 cursor-pointer'
          onClick={() => handleUseDefaultChange(true)}
          data-testid='reviewer-section-button-selected'
        >
          {useDefault ? (
            <SelectedOkIcon size={16} className='mt-[3px] shrink-0 text-base-text-green-v2' />
          ) : (
            <NotSelectedIcon size={16} className='mt-[3px] shrink-0 text-black-clear-35-v2' />
          )}
          <div className='flex min-w-0 flex-1 flex-col gap-1'>
            <div className='flex items-center gap-1.5'>
              <p className='text-sm font-semibold leading-[22px] text-black-clear-85-v2'>
                <Trans>Default</Trans>
              </p>
              <BuiltinSubagentBadge />
            </div>
            <p className='text-xs leading-[18px] text-black-clear-45-v2'>
              <Trans>
                Verdent automatically selects the optimal model combination, intelligently adapting
                to task complexity.
              </Trans>
            </p>
            {defaultModels.length > 0 ? (
              <div className='mt-1 flex min-h-8 flex-wrap items-center gap-1 rounded-[8px] border border-black-clear-8-v2 bg-white py-1.5 pl-1.5 pr-2 dark:bg-black-clear-4-v2'>
                {defaultModels.map((key, index) => (
                  <ReviewModelTag
                    key={key}
                    modelKey={key}
                    idPrefix='reviewer-default-'
                    dimmed={!multiModel && index > 0}
                  />
                ))}
              </div>
            ) : (
              <p className='mt-1 text-xs leading-[18px] text-black-clear-35-v2'>
                {t`当前将自动使用工作区默认模型组合。`}
              </p>
            )}
          </div>
        </div>

        {/* Custom option */}
        <div className={cn('flex items-start gap-2 px-5 pb-3', hasRetiredModel && 'opacity-50')}>
          <button
            type='button'
            className='mt-[3px] shrink-0 cursor-pointer'
            onClick={() => handleUseDefaultChange(false)}
            data-testid='reviewer-section-button-selected-2'
          >
            {!useDefault ? (
              <SelectedOkIcon size={16} className='text-base-text-green-v2' />
            ) : (
              <NotSelectedIcon size={16} className='text-black-clear-35-v2' />
            )}
          </button>
          <div className='flex min-w-0 flex-1 flex-col gap-1'>
            <div
              className='flex cursor-pointer flex-col gap-1'
              onClick={() => handleUseDefaultChange(false)}
            >
              <div className='flex items-center gap-1'>
                <p className='text-sm font-semibold leading-[22px] text-black-clear-85-v2'>
                  <Trans>Custom</Trans>
                </p>
                {hasRetiredModel && (
                  <span className='text-xs leading-[18px] text-[#e5484d]'>
                    <Trans>Contains retired model</Trans>
                  </span>
                )}
              </div>
              <p className='text-xs leading-[18px] text-black-clear-45-v2'>
                <Trans>
                  Select up to 3 models. The first is the primary. The agent uses one or multiple
                  models based on task complexity.
                </Trans>
              </p>
            </div>
            <div ref={containerRef} className='mt-1'>
              <Popover
                triggerScaleOnOpen={false}
                isOpen={isPopoverOpen}
                onOpenChange={open => {
                  if (open && containerRef.current) {
                    setContainerWidth(containerRef.current.offsetWidth);
                    appController.refreshAgentModelsForSelector();
                  }
                  setIsPopoverOpen(open);
                }}
                placement='bottom-start'
                style={{ zIndex: 100002 }}
              >
                <PopoverTrigger>
                  <div className='flex min-h-8 cursor-pointer items-start justify-between rounded-[8px] border border-border-clear-6-4-v2 bg-background-feed-AI-background-v2 py-1.5 pl-1.5 pr-2'>
                    <div className='flex min-w-0 flex-1 flex-wrap gap-1'>
                      {userModels.map((modelKey, index) => (
                        <ReviewModelTag
                          key={modelKey}
                          modelKey={modelKey}
                          idPrefix='reviewer-user-'
                          removable={userModels.length > 1 || !allModelKeys.has(modelKey)}
                          onRemove={() => handleRemoveModel(modelKey)}
                          dimmed={!multiModel && index > 0}
                        />
                      ))}
                    </div>
                    <div className='flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-black-clear-6-v2'>
                      {isPopoverOpen ? (
                        <ArrowUpAIcon size={12} className='text-black-clear-85-v2' />
                      ) : (
                        <ArrowDownAIcon size={12} className='text-black-clear-85-v2' />
                      )}
                    </div>
                  </div>
                </PopoverTrigger>
                <PopoverContent className='popover-dropdown !overflow-hidden'>
                  <div className='flex min-h-0 flex-col'>
                    {containerWidth > 0 && (
                      <div className='h-0 shrink-0' style={{ minWidth: containerWidth - 12 }} />
                    )}

                    <div
                      ref={modelListRef}
                      className={`flex flex-col gap-[2px] overflow-y-auto ${
                        'h-[368px]'
                      }`}
                    >
                      {availableModels.map(model => {
                      const Icon = model.isCustom
                        ? getModelIconByModelId(model.key, model.icon)
                        : getModelIcon(model.icon);
                      const providerLabel = model.isCustom
                        ? (getByokProviderLabel(model.providerType) ?? 'Custom')
                        : undefined;
                      const isSelected = userModels.includes(model.key);
                      const isDisabled = !isSelected && userModels.length >= MAX_REVIEW_MODELS;
                      const isByokInvalid = model.isCustom && model.status === 'invalid';
                      const isEcoModel = model.isEcoModel === true;
                      const isLimitFree = model.isLimitFree === true;
                      const isDisabledInEcoMode = false;
                      return (
                        <div
                          key={model.key}
                          ref={
                            model.key === firstSelectedModelKey ? firstSelectedModelRef : undefined
                          }
                          onClick={() => {
                            if (isByokInvalid || isDisabledInEcoMode) return;
                            if (isDisabled) {
                              toastController.info({
                                title: t`Unselect one of the chosen models before adding a new one`,
                              });
                              return;
                            }
                            handleToggleModel(model.key);
                          }}
                          className={`flex h-[30px] cursor-pointer items-center gap-1 rounded-[8px] px-[6px] py-[3px] ${
                            isSelected ? 'bg-black-clear-4-v2' : ''
                          } ${
                            isDisabled || isByokInvalid || isDisabledInEcoMode
                              ? 'cursor-not-allowed opacity-50'
                              : 'hover:bg-black-clear-4-v2'
                          }`}
                        >
                          <Icon className='h-3.5 w-3.5 shrink-0' />
                          <span className='text-[14px] leading-[22px] text-black-clear-85-v2'>
                            {model.label}
                          </span>
                          {isEcoModel && (
                            <span className='inline-flex h-[15px] shrink-0 items-center justify-center whitespace-nowrap rounded-[2px] bg-black-clear-4-v2 px-[4px] text-[10px] font-medium leading-[15px] text-black-clear-35-v2'>
                              <Trans>Eco</Trans>
                            </span>
                          )}
                          {isLimitFree && (
                            <span className='inline-flex h-[15px] shrink-0 items-center justify-center whitespace-nowrap rounded-[2px] bg-black-clear-4-v2 px-[4px] text-[10px] font-medium leading-[15px] text-black-clear-35-v2'>
                              <Trans>Free</Trans>
                            </span>
                          )}
                          {providerLabel && (
                            <span className='inline-flex h-[15px] shrink-0 items-center justify-center whitespace-nowrap rounded-[2px] bg-black-clear-4-v2 px-[4px] text-[10px] font-medium leading-[15px] text-black-clear-35-v2'>
                              {providerLabel}
                            </span>
                          )}
                          <span className='flex-1 text-[14px] leading-[22px] text-black-clear-45-v2'>
                            {model.contextWindow ? `context:${model.contextWindow}` : ''}
                          </span>
                          {isSelected ? (
                            <SelectedOkIcon size={14} className='text-base-text-green-v2' />
                          ) : (
                            <NotSelectedIcon size={14} className='text-black-clear-35-v2' />
                          )}
                        </div>
                      );
                      })}
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </div>
        </div>
        </div>
      </SettingsGroup>

      {/* Review rules */}
      <SettingsGroup title={<Trans>Review rules</Trans>}>
        <SettingsRulesEditor value={appController.reviewRules} onChange={handleRulesChange} />
      </SettingsGroup>
    </div>
  );
});

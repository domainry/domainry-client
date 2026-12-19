import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Card, CardBody, Tooltip } from '@verdent/design';
import {
  EditPencilIcon,
  TrashIcon,
  WarnFillingIcon,
} from '@verdent/design/icons';
import { Button, IconButton, Switch } from '@verdent/design/v2';
import { ByokCatalogState, ByokProviderConfig } from '@verdent/main/types';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { getModelIconByModelId } from '../../../utils/modelIconMapping';
import { BasicAdaptationBadge } from './BasicAdaptationBadge';
import {
  isChildModelToggleDisabled,
  toggleChildModelWithParent,
} from './parentChildModelToggle';
import { showAddedToProjectModelsMessage } from './projectModelMessage';
import { appController } from '../../../models/AppController';
import { appViewModel } from '../../AppViewModel';

function endpointLabel(baseUrl: string): string {
  try { return new URL(baseUrl).host; }
  catch { return 'Invalid URL'; }
}

interface ApiKeySectionProps {
  catalog: ByokCatalogState['providers'];
  providers: ByokProviderConfig[];
  onEdit: (provider: ByokProviderConfig, modelKey: string) => void;
  onDelete: (providerId: string) => Promise<unknown>;
  onDeleteModel: (providerId: string, modelKey: string) => Promise<unknown>;
  onToggleProvider: (providerId: string, enabled: boolean) => Promise<unknown>;
  onToggleModel: (providerId: string, modelKey: string, enabled: boolean) => Promise<unknown>;
  isDisabled?: boolean;
}

export const ApiKeySection = observer(
  ({
    catalog,
    providers,
    onEdit,
    onDelete,
    onDeleteModel,
    onToggleProvider,
    onToggleModel,
    isDisabled = false,
  }: ApiKeySectionProps) => {
    useLingui();
    const [hoveredBasicModelKey, setHoveredBasicModelKey] = useState<string>();
    const [refreshingId, setRefreshingId] = useState<string>();
    const refreshModels = async (providerId: string) => {
      setRefreshingId(providerId);
      try { await appController.refreshModelServers(providerId); }
      catch (error) { appViewModel.showErrorToast(t`模型列表刷新失败`, error); }
      finally { setRefreshingId(undefined); }
    };

    const catalogMap = new Map(catalog.map(provider => [provider.type, provider]));
    const availableProviders = providers;
    const handleDeleteProvider = (providerId: string) => {
      void onDelete(providerId);
    };
    const handleToggleProvider = async (
      providerId: string,
      enabled: boolean,
      showSuccess = true,
    ) => {
      await onToggleProvider(providerId, enabled);
      if (enabled && showSuccess) {
        showAddedToProjectModelsMessage();
      }
    };
    const handleDeleteModel = (providerId: string, modelKey: string) => {
      void onDeleteModel(providerId, modelKey);
    };
    const handleToggleModel = async (
      provider: ByokProviderConfig,
      modelKey: string,
      enabled: boolean,
    ) => {
      await toggleChildModelWithParent({
        parentEnabled: provider.enabled,
        nextEnabled: enabled,
        enableParent: () => handleToggleProvider(provider.id, true, false),
        toggleChild: nextEnabled => onToggleModel(provider.id, modelKey, nextEnabled),
      });
      if (enabled) {
        showAddedToProjectModelsMessage();
      }
    };

    if (availableProviders.length === 0) {
      return (
        <div className='flex flex-col items-center justify-center gap-1 rounded-[12px] border-[0.5px] border-black-clear-8-v2 bg-white py-6 dark:bg-black-clear-4-v2'>
          <div className='text-sm font-semibold leading-[22px] text-black-clear-45-v2'>
            <Trans>No API keys. Add one to begin.</Trans>
          </div>
          <div className='text-xs leading-[18px] text-black-clear-25-v2'>
            <Trans>Click "Add API key" to add your first API key.</Trans>
          </div>
        </div>
      );
    }

    return (
      <div className='space-y-6'>
        {availableProviders.map(provider => {
          const catalogProvider = catalogMap.get(provider.type);
          const catalogModelsMap = new Map(
            (catalogProvider?.models ?? []).map(model => [model.modelId, model]),
          );
          const label = provider.name || catalogProvider?.label || provider.displayName;
          const providerLabel = provider.baseUrl ? `${label} · ${endpointLabel(provider.baseUrl)}` : label;
          return (
            <section
              key={provider.id}
              className='group/provider flex flex-col gap-2.5'
            >
              <div className='flex items-center justify-between gap-3 pr-5'>
                <h3 className='min-w-0 flex-1 truncate text-sm font-semibold leading-[22px] text-black-clear-85-v2'>
                  {providerLabel}
                </h3>
                <div className='flex shrink-0 items-center gap-3'>
                  {provider.autoDiscoverModels && <>
                    <Button variant='ghost' size={24} isLoading={refreshingId === provider.id} isDisabled={isDisabled || refreshingId !== undefined} onPress={() => void refreshModels(provider.id)}>{t`刷新模型`}</Button>
                    <IconButton size='sm' icon={<EditPencilIcon />} tooltip={t`配置模型服务`} onPress={() => onEdit(provider, provider.models[0]?.key ?? '')} isDisabled={isDisabled} />
                  </>}
                  <div className='invisible flex items-center opacity-0 transition-opacity group-hover/provider:visible group-hover/provider:opacity-100'>
                    <IconButton
                      size='sm'
                      icon={<TrashIcon />}
                      tooltip={t`Delete all`}
                      className='text-black-clear-65-v2'
                      onPress={() => handleDeleteProvider(provider.id)}
                      isDisabled={isDisabled}
                      data-testid={`api-key-section-provider-delete-${provider.id}`}
                    />
                  </div>
                  <Switch
                    data-testid={`api-key-section-provider-toggle-${provider.id}`}
                    size='sm'
                    isSelected={provider.enabled}
                    isDisabled={isDisabled}
                    onValueChange={value => {
                      void handleToggleProvider(provider.id, value);
                    }}
                  />
                </div>
              </div>
              <Card
                data-testid={`api-key-section-provider-${provider.id}`}
                className='border-[0.5px] border-black-clear-8-v2 bg-white dark:bg-black-clear-4-v2 !rounded-[12px]'
                shadow='none'
              >
                <CardBody className='p-0'>
                  {provider.models.map((model, index) => {
                    const catalogModel = catalogModelsMap.get(model.modelId);
                    const modelLabel = catalogModel?.label ?? model.label;
                    const modelIcon = catalogModel?.icon ?? model.icon;
                    const modelDescription = catalogModel?.description ?? model.description;
                    const ModelIcon = getModelIconByModelId(model.modelId, modelIcon);
                    const showWarning = model.status === 'invalid';
                    const usesBasicAdaptation = model.isBasicAdaptation === true;

                    return (
                      <div key={model.key}>
                        {index > 0 && (
                          <div className='mx-5 h-0 border-t-[0.5px] border-black-clear-8-v2' />
                        )}
                        <div
                          data-testid={`api-key-section-model-${provider.id}-${model.key}`}
                          className='group flex items-center gap-3 px-5 py-3'
                          onMouseEnter={() => {
                            if (usesBasicAdaptation) setHoveredBasicModelKey(model.key);
                          }}
                          onMouseLeave={() => {
                            if (hoveredBasicModelKey === model.key) {
                              setHoveredBasicModelKey(undefined);
                            }
                          }}
                        >
                          <div className='min-w-0 flex-1'>
                            <div className='flex items-center gap-2 text-sm font-normal leading-[22px] text-black-clear-85-v2'>
                              <ModelIcon className='size-4 shrink-0' />
                              <span className='truncate'>{modelLabel}</span>
                              {usesBasicAdaptation && (
                                <BasicAdaptationBadge
                                  isTooltipOpen={hoveredBasicModelKey === model.key}
                                />
                              )}
                              {showWarning && (
                                <Tooltip
                                  content={t`Your API key is no longer valid. Please update it.`}
                                >
                                  <WarnFillingIcon className='size-4 shrink-0 text-status-error-error-v2' />
                                </Tooltip>
                              )}
                            </div>
                            {modelDescription && (
                              <p className='line-clamp-2 pl-6 text-xs leading-[18px] text-black-clear-35-v2'>
                                {modelDescription}
                              </p>
                            )}
                          </div>
                          <div className='flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100'>
                            <IconButton
                              size='sm'
                              icon={<EditPencilIcon />}
                              tooltip={provider.autoDiscoverModels ? t`配置模型服务` : t`Modify key`}
                              className='text-black-clear-65-v2'
                              isDisabled={isDisabled}
                              onPress={() => onEdit(provider, model.key)}
                              data-testid={`api-key-section-model-edit-${provider.id}-${model.key}`}
                            />
                            {!provider.autoDiscoverModels && <IconButton
                              size='sm'
                              icon={<TrashIcon />}
                              tooltip={t`Delete`}
                              className='text-black-clear-65-v2'
                              isDisabled={isDisabled}
                              onPress={() => handleDeleteModel(provider.id, model.key)}
                              data-testid={`api-key-section-model-delete-${provider.id}-${model.key}`}
                            />}
                          </div>
                          <Tooltip content={t`Enable to select directly in chat`}>
                            <Switch
                              data-testid={`api-key-section-model-toggle-${provider.id}-${model.key}`}
                              size='sm'
                              className={showWarning ? 'opacity-50' : ''}
                              isSelected={model.enabled}
                              isDisabled={isChildModelToggleDisabled(
                                provider.enabled,
                                model.enabled,
                                isDisabled || showWarning,
                              )}
                              onValueChange={value => {
                                void handleToggleModel(provider, model.key, value);
                              }}
                            />
                          </Tooltip>
                        </div>
                      </div>
                    );
                  })}
                </CardBody>
              </Card>
            </section>
          );
        })}
      </div>
    );
  },
);

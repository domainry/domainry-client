import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { ArrowDownAIcon, ClosureIcon, WarnFillingIcon } from '@verdent/design/icons';
import { Button, Input, MessageItem, Modal, Popover, PopoverTrigger } from '@verdent/design/v2';
import {
  ByokCatalogModel,
  ByokProviderCatalogEntry,
  ByokProviderConfig,
  ByokProviderType,
} from '@verdent/main/types';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getModelIconByModelId } from '@/utils/modelIconMapping';
import { ipcService } from '../../../services/IPCService';
import { MenuItem, MenuPopoverContent } from '../../common/PopoverMenu';
import { SettingsModelMultiSelect } from '../SettingsModelMultiSelect';
import { BasicAdaptationBadge } from './BasicAdaptationBadge';
import {
  applyAdaptationCapabilities,
  applyBasicAdaptationCapabilities,
  getBasicAdaptationModelIds,
  matchCatalogModel,
} from '../../../utils/byokModelAdaptation';

type ValidationStatus = 'idle' | 'validating' | 'valid' | 'invalid';
const DEFAULT_PROVIDER_MODELS_LIMIT = 10;
const MENU_POPOVER_HORIZONTAL_PADDING = 12;

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (input: {
    id?: string;
    type: ByokProviderType;
    apiKey: string;
    modelIds: string[];
    models?: ByokCatalogModel[];
    baseUrl?: string;
  }) => Promise<void>;
  provider: ByokProviderConfig | null;
  providerApiKey?: string;
  editingModelKey?: string | null;
  catalog: ByokProviderCatalogEntry[];
  isDisabled?: boolean;
  disabledReason?: string | null;
  validationStatus?: ValidationStatus;
  validationError?: string;
  allowCustomBaseUrl?: boolean;
  allowCustomModel?: boolean;
}

function ModelTag({
  model,
  usesBasicAdaptation,
  onRemove,
  isDisabled,
  idPrefix = '',
}: {
  model: ByokCatalogModel;
  usesBasicAdaptation?: boolean;
  onRemove: () => void;
  isDisabled?: boolean;
  idPrefix?: string;
}) {
  const Icon = getModelIconByModelId(model.modelId, model.icon);

  return (
    <span className='flex h-6 shrink-0 items-center gap-1 rounded-[6px] border-[0.5px] border-black-clear-8-v2 px-1 py-0.5'>
      <Icon className='h-3.5 w-3.5 shrink-0' />
      <span className='whitespace-nowrap text-[13px] leading-5 text-black-clear-85-v2'>
        {model.label}
      </span>
      {usesBasicAdaptation ? (
        <BasicAdaptationBadge showTooltip={false} />
      ) : null}
      {!isDisabled && (
        <span
          role='button'
          tabIndex={0}
          className='flex h-3 w-3 shrink-0 items-center justify-center text-black-clear-100-v2'
          onClick={e => {
            e.stopPropagation();
            onRemove();
          }}
          onKeyDown={event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            event.stopPropagation();
            onRemove();
          }}
          data-testid={`${idPrefix}api-key-modal-button-${model.modelId}`}
        >
          <ClosureIcon size={12} />
        </span>
      )}
    </span>
  );
}

// TODO swap with ipcService.byok.detectProvider(key) once backend lands
function detectProviderFromKey(
  key: string,
  catalog: ByokProviderCatalogEntry[],
): ByokProviderType | undefined {
  const trimmed = key.trim();
  if (!trimmed) return undefined;
  const has = (type: string) => catalog.some(c => c.type === type);
  if (trimmed.startsWith('sk-ant-') && has('anthropic')) return 'anthropic' as ByokProviderType;
  if (trimmed.startsWith('sk-or-') && has('openrouter')) return 'openrouter' as ByokProviderType;
  if (trimmed.startsWith('sk-') && has('openai')) return 'openai' as ByokProviderType;
  return undefined;
}

export function ProviderSelect({
  catalog,
  value,
  onChange,
  isDisabled,
}: {
  catalog: ByokProviderCatalogEntry[];
  value?: ByokProviderType;
  onChange: (providerType: ByokProviderType) => void;
  isDisabled?: boolean;
}) {
  const canOpen = !isDisabled && catalog.length > 0;
  const [isOpen, setIsOpen] = useState(false);
  const [menuWidth, setMenuWidth] = useState<number>();
  const triggerRef = useRef<HTMLButtonElement>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen && !canOpen) return;
    if (nextOpen) setMenuWidth(triggerRef.current?.getBoundingClientRect().width);
    setIsOpen(nextOpen);
  };

  return (
    <Popover
      placement='bottom-start'
      offset={4}
      triggerScaleOnOpen={false}
      isOpen={canOpen && isOpen}
      onOpenChange={handleOpenChange}
    >
      <PopoverTrigger>
        <Button
          ref={triggerRef}
          variant='outline'
          size={32}
          isDisabled={!canOpen}
          aria-label={t`Provider`}
          aria-haspopup='menu'
          aria-expanded={canOpen && isOpen}
          data-testid='api-key-modal-provider-select'
          className='w-full min-w-0 justify-between px-2 font-normal'
        >
          <span
            className={
              value
                ? 'truncate text-sm leading-[22px] text-black-clear-85-v2'
                : 'truncate text-sm leading-[22px] text-black-clear-25-v2'
            }
          >
            {catalog.find(item => item.type === value)?.label ?? t`Select an option`}
          </span>
          <ArrowDownAIcon
            className={`h-3 w-3 shrink-0 text-black-clear-85-v2 transition-transform ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </Button>
      </PopoverTrigger>
      <MenuPopoverContent
        contentClassName='!min-w-0 !max-w-[calc(100vw-24px)] !shadow-[0px_4px_10px_0px_rgba(0,0,0,0.1)]'
        className='min-w-0'
        style={
          typeof menuWidth === 'number' && menuWidth > 0
            ? { minWidth: menuWidth - MENU_POPOVER_HORIZONTAL_PADDING }
            : undefined
        }
      >
        {catalog.map(item => (
          <MenuItem
            key={item.type}
            label={item.label}
            isSelected={item.type === value}
            testId={`api-key-modal-provider-${item.type}`}
            onClick={() => {
              onChange(item.type);
              setIsOpen(false);
            }}
          />
        ))}
      </MenuPopoverContent>
    </Popover>
  );
}

function ModelMultiSelect({
  models,
  basicAdaptationModelIds,
  selectedIds,
  disabledIds,
  onToggle,
  onToggleAll,
  onSearchChange,
  isDisabled,
  isLoading,
}: {
  models: ByokCatalogModel[];
  basicAdaptationModelIds: Set<string>;
  selectedIds: string[];
  disabledIds?: Set<string>;
  onToggle: (modelId: string, model?: ByokCatalogModel) => void;
  onToggleAll: (nextSelected: boolean, models: ByokCatalogModel[]) => void;
  onSearchChange?: (query: string) => void;
  isDisabled?: boolean;
  isLoading?: boolean;
}) {
  const [hoveredModelId, setHoveredModelId] = useState<string>();
  const options = useMemo(
    () =>
      models.map(model => {
        const Icon = getModelIconByModelId(model.modelId, model.icon);
        const usesBasicAdaptation = basicAdaptationModelIds.has(model.modelId);
        const isModelDisabled = disabledIds?.has(model.modelId) ?? false;
        return {
          key: model.modelId,
          label: model.label,
          icon: <Icon className='h-[14px] w-[14px]' />,
          disabled: isModelDisabled,
          disabledTooltip: isModelDisabled
            ? usesBasicAdaptation
              ? t`This model has already been added.\nContext window is fixed at 256K, and thinking level adjustment is not available. Other features work normally.`
              : t`This model has already been added.`
            : undefined,
          section: usesBasicAdaptation
            ? { key: 'basic-adaptation', label: t`Not fully adapted` }
            : undefined,
          labelEndContent: usesBasicAdaptation ? (
            <BasicAdaptationBadge isTooltipOpen={hoveredModelId === model.modelId} />
          ) : undefined,
          onHoverChange: usesBasicAdaptation && !isModelDisabled
            ? (hovered: boolean) => setHoveredModelId(hovered ? model.modelId : undefined)
            : undefined,
        };
      }),
    [basicAdaptationModelIds, disabledIds, hoveredModelId, models],
  );

  return (
    <SettingsModelMultiSelect
      options={options}
      selectedKeys={selectedIds}
      renderSelectedItem={modelId => {
        const model = models.find(item => item.modelId === modelId);
        if (!model) return null;
        return (
          <ModelTag
            key={model.modelId}
            model={model}
            usesBasicAdaptation={basicAdaptationModelIds.has(model.modelId)}
            idPrefix='api-key-modal-'
            onRemove={() => !isDisabled && onToggle(model.modelId)}
            isDisabled={isDisabled || disabledIds?.has(model.modelId)}
          />
        );
      }}
      onToggle={modelId => {
        const model = models.find(item => item.modelId === modelId);
        if (model) onToggle(modelId, model);
      }}
      onToggleAll={(nextSelected, visibleOptions) =>
        onToggleAll(
          nextSelected,
          visibleOptions.flatMap(option => {
            const model = models.find(item => item.modelId === option.key);
            return model ? [model] : [];
          }),
        )
      }
      onSearchChange={onSearchChange}
      status={{ isDisabled, isLoading }}
      identity={{ ariaLabel: t`Select models`, testIdPrefix: 'api-key-modal-' }}
      testIds={{
        search: 'api-key-modal-input-text',
        selectAll: 'api-key-modal-button-select-all',
        option: modelId => `api-key-modal-button-${modelId}`,
      }}
    />
  );
}

function ValidationBadge({ status, error }: { status: ValidationStatus; error?: string }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    setVisible(true);
    if (status === 'invalid') {
      const timer = setTimeout(() => setVisible(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [status, error]);

  if (status === 'idle' || status === 'validating' || status === 'valid' || !visible) return null;
  return (
    <span className='inline-flex items-center gap-1 rounded-[6px] border border-[rgba(254,71,71,0.20)] bg-[rgba(254,71,71,0.20)] px-2 py-0.5 text-[12px] leading-4 text-[#B42318] shadow-[0_4px_10px_0_rgba(0,0,0,0.10)] backdrop-blur-[15px] dark:text-[#FDA29B]'>
      <WarnFillingIcon className='h-3.5 w-3.5 text-[#FE4747]' />
      {error || <Trans>Failed to add</Trans>}
    </span>
  );
}

interface ApiKeyModalFieldsState {
  disabledReason?: string | null;
  catalog: ByokProviderCatalogEntry[];
  providerType?: ByokProviderType;
  isDisabled: boolean;
  isEditing: boolean;
  selectedCatalog?: ByokProviderCatalogEntry;
  apiKey: string;
  validationStatus: ValidationStatus;
  validationError?: string;
  effectiveModels: ByokCatalogModel[];
  selectedModelIds: string[];
  disabledModelIds?: Set<string>;
  isLoadingModels: boolean;
  isUsingCatalogFallback: boolean;
  modelsError: string | null;
  allowCustomBaseUrl: boolean;
  customBaseUrl: string;
  onProviderChange: (providerType: ByokProviderType) => void;
  onApiKeyChange: (value: string) => void;
  onToggleModel: (modelId: string, model?: ByokCatalogModel) => void;
  onToggleAllModels: (nextSelected: boolean, models: ByokCatalogModel[]) => void;
  onModelSearchChange: (query: string) => void;
  onCustomBaseUrlChange: (value: string) => void;
}

function ApiKeyModalFields({ state }: { state: ApiKeyModalFieldsState }) {
  const {
    disabledReason,
    catalog,
    providerType,
    isDisabled,
    isEditing,
    selectedCatalog,
    apiKey,
    validationStatus,
    validationError,
    effectiveModels,
    selectedModelIds,
    disabledModelIds,
    isLoadingModels,
    isUsingCatalogFallback,
    modelsError,
    allowCustomBaseUrl,
    customBaseUrl,
    onProviderChange,
    onApiKeyChange,
    onToggleModel,
    onToggleAllModels,
    onModelSearchChange,
    onCustomBaseUrlChange,
  } = state;
  const catalogModels = selectedCatalog?.models ?? [];
  const basicAdaptationModelIds = getBasicAdaptationModelIds(effectiveModels, catalogModels);
  const selectedBasicModels = effectiveModels.filter(
    model => selectedModelIds.includes(model.modelId) && basicAdaptationModelIds.has(model.modelId),
  );
  const selectedBasicModelLabels = selectedBasicModels.map(model => model.label).join(', ');

  return (
    <div className='flex flex-col gap-4 pt-5'>
      {disabledReason && (
        <div className='rounded-[6px] border border-black-clear-6-v2 bg-black-clear-2-v2 px-3 py-2 text-[12px] leading-[18px] text-black-clear-65-v2'>
          {disabledReason}
        </div>
      )}
      <div className='flex flex-col gap-2'>
        <label
          className='text-[13px] font-medium leading-5 text-black-clear-100-v2'
          data-testid='api-key-modal-label-provider'
        >
          <Trans>Provider</Trans>
        </label>
        <ProviderSelect
          catalog={catalog}
          value={providerType}
          isDisabled={isDisabled || isEditing}
          onChange={onProviderChange}
        />
      </div>

      <div className='flex flex-col gap-2'>
        <div className='flex items-center justify-between gap-2'>
          <label
            className='text-[13px] font-medium leading-5 text-black-clear-100-v2'
            data-testid='api-key-modal-label'
          >
            {t`API key (optional)`}
          </label>
          {selectedCatalog?.getApiKeyUrl && (
            <button
              type='button'
              className='text-[11px] leading-4 text-black-clear-65-v2 hover:text-black-clear-100-v2'
              disabled={isDisabled}
              onClick={() => ipcService.file.openExternal(selectedCatalog.getApiKeyUrl!)}
              data-testid='api-key-modal-button-get-api-key'
            >
              <Trans>Get API key</Trans>
            </button>
          )}
        </div>
        <Input
          data-testid='api-key-modal-api-key-input'
          type='text'
          placeholder={t`Enter`}
          value={apiKey}
          onValueChange={onApiKeyChange}
          isDisabled={isDisabled}
        />
      </div>

      <div className='flex flex-col gap-2'>
        <div className='relative flex items-center gap-2'>
          <label
            className='text-[13px] font-medium leading-5 text-black-clear-100-v2'
            data-testid='api-key-modal-label-model'
          >
            <Trans>Model</Trans>
          </label>
          <div className='absolute left-1/2 -translate-x-1/2'>
            <ValidationBadge status={validationStatus} error={validationError} />
          </div>
        </div>
        <ModelMultiSelect
          models={effectiveModels}
          basicAdaptationModelIds={basicAdaptationModelIds}
          selectedIds={selectedModelIds}
          disabledIds={disabledModelIds}
          onToggle={onToggleModel}
          onToggleAll={onToggleAllModels}
          onSearchChange={onModelSearchChange}
          isDisabled={isDisabled || isEditing || !providerType}
          isLoading={isLoadingModels}
        />
        {!isLoadingModels && selectedBasicModels.length > 0 ? (
          <MessageItem
            id='api-key-basic-adaptation-info'
            type='info'
            isPersistent
            iconSize={16}
            alignIconToFirstLine
            className='!mb-0 w-full min-w-0 max-w-none !translate-y-0 !opacity-100 !shadow-none !transition-none [&>div:first-child]:h-[18px] [&>div:last-child]:text-[12px] [&>div:last-child]:leading-[18px]'
            onClose={() => undefined}
            content={
              <span>
                <strong className='font-semibold'>{selectedBasicModelLabels}</strong>{' '}
                {selectedBasicModels.length === 1
                  ? t`has not been fully adapted yet. Context window defaults to 256K, and thinking level adjustment is not available.`
                  : t`have not been fully adapted yet. Context windows default to 256K, and thinking level adjustment is not available.`}
              </span>
            }
          />
        ) : (
          <p className='text-[11px] leading-4 text-black-clear-45-v2'>
            {t`Models come from the built-in list. Some models may use basic adaptation. Select a model to review detailed support.`}
          </p>
        )}
        {modelsError && !isLoadingModels && !isUsingCatalogFallback && (
          <p className='text-[11px] leading-4 text-state-error-v2'>{modelsError}</p>
        )}
      </div>

      {allowCustomBaseUrl ? (
        <div className='flex flex-col gap-2'>
          <label
            className='text-[13px] font-medium leading-5 text-black-clear-100-v2'
            data-testid='api-key-modal-label-base-url'
          >
            <Trans>Base URL</Trans>
          </label>
          <Input
            type='text'
            placeholder={selectedCatalog?.defaultBaseUrl ?? t`Enter`}
            value={customBaseUrl}
            onValueChange={onCustomBaseUrlChange}
            isDisabled={isDisabled || !providerType}
          />
        </div>
      ) : selectedCatalog?.defaultBaseUrl ? (
        <div className='flex flex-col gap-2'>
          <label
            className='text-[13px] font-medium leading-5 text-black-clear-100-v2'
            data-testid='api-key-modal-label-base-url-2'
          >
            <Trans>Base URL</Trans>
          </label>
          <div className='flex h-8 w-full items-center rounded-[8px] border border-border-clear-6-4-v2 bg-background-feed-AI-background-v2 px-2 text-sm leading-[22px] text-black-clear-45-v2'>
            {selectedCatalog.defaultBaseUrl}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export const ApiKeyModal = observer(
  ({
    isOpen,
    onClose,
    onSubmit,
    provider,
    providerApiKey,
    editingModelKey,
    catalog = [],
    isDisabled = false,
    disabledReason,
    validationStatus = 'idle',
    validationError,
    allowCustomBaseUrl = true,
    allowCustomModel = true,
  }: ApiKeyModalProps) => {
    useLingui();
    const isEditing = provider !== null;
    const latestProviderRequestRef = useRef<string | null>(null);

    const [providerType, setProviderType] = useState<ByokProviderType | undefined>(undefined);
    const [selectedModelIds, setSelectedModelIds] = useState<string[]>([]);
    const [apiKey, setApiKey] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [liveModels, setLiveModels] = useState<ByokCatalogModel[] | null>(null);
    const [isLoadingModels, setIsLoadingModels] = useState(false);
    const [modelsError, setModelsError] = useState<string | null>(null);
    const [modelSearchQuery, setModelSearchQuery] = useState('');
    const [selectedSearchModels, setSelectedSearchModels] = useState<ByokCatalogModel[]>([]);
    const [customBaseUrl, setCustomBaseUrl] = useState('');

    const disabledModelIds: string[] | undefined = undefined;

    const selectedCatalog = useMemo(() => {
      const catalog_item = catalog.find(item => item.type === providerType);
      return catalog_item;
    }, [catalog, providerType]);

    useEffect(() => {
      if (!isOpen) return;
      let isCancelled = false;
      const nextProviderType = provider?.type;
      const enabledModelIds = provider
        ? provider.models
            .filter(m => (editingModelKey ? m.key === editingModelKey : m.enabled))
            .map(m => m.modelId)
        : [];

      setProviderType(nextProviderType);
      setSelectedModelIds(enabledModelIds);
      setApiKey('');
      setCustomBaseUrl(
        provider?.baseUrl ?? catalog.find(item => item.type === nextProviderType)?.defaultBaseUrl ?? '',
      );

      if (provider && providerApiKey !== undefined) {
        latestProviderRequestRef.current = null;
        setApiKey(providerApiKey);
      } else if (provider) {
        latestProviderRequestRef.current = provider.id;
        ipcService.byok.getProviderApiKey(provider.id).then(key => {
          if (!isCancelled && latestProviderRequestRef.current === provider.id && key) {
            setApiKey(key);
          }
        });
      } else {
        latestProviderRequestRef.current = null;
      }

      return () => {
        isCancelled = true;
      };
    }, [isOpen, provider, providerApiKey]);

    useEffect(() => {
      setLiveModels(null);
      setModelsError(null);
      setModelSearchQuery('');
      setSelectedSearchModels([]);
    }, [providerType]);

    useEffect(() => {
      if (isEditing) return;
      const trimmedKey = apiKey.trim();
      if (!providerType) {
        setLiveModels(null);
        setIsLoadingModels(false);
        setModelsError(null);
        return;
      }
      let cancelled = false;
      setIsLoadingModels(true);
      setModelsError(null);
      const handle = window.setTimeout(() => {
        const baseUrl = allowCustomBaseUrl
          ? customBaseUrl.trim() || undefined
          : selectedCatalog?.defaultBaseUrl;
        ipcService.byok
          .listProviderModelsByKey(providerType, trimmedKey, baseUrl)
          .then(models => {
            if (cancelled) return;
            setLiveModels(models);
            setIsLoadingModels(false);
          })
          .catch((err: unknown) => {
            if (cancelled) return;
            setLiveModels(null);
            setModelsError(err instanceof Error ? err.message : String(err));
            setIsLoadingModels(false);
          });
      }, 600);
      return () => {
        cancelled = true;
        window.clearTimeout(handle);
      };
    }, [
      providerType,
      apiKey,
      isEditing,
      selectedCatalog?.defaultBaseUrl,
      customBaseUrl,
      allowCustomBaseUrl,
    ]);

    const customSearchModel = useMemo<ByokCatalogModel | null>(() => {
      const trimmedQuery = modelSearchQuery.trim();
      if (!allowCustomModel || !trimmedQuery || !selectedCatalog) return null;
      return {
        modelId: trimmedQuery,
        label: trimmedQuery,
        icon: selectedCatalog.icon,
        isCustom: true,
      };
    }, [allowCustomModel, modelSearchQuery, selectedCatalog]);

    const isUsingCatalogFallback = useMemo(
      () =>
        !isEditing &&
        !!modelsError &&
        !!selectedCatalog &&
        Array.isArray(selectedCatalog.models) &&
        selectedCatalog.models.length > 0,
      [isEditing, modelsError, selectedCatalog],
    );

    const effectiveModels = useMemo<ByokCatalogModel[]>(() => {
      const catalogModels = selectedCatalog?.models ?? [];
      if (isEditing && provider) {
        return provider.models
          .filter(m => m.key === editingModelKey)
          .map(model => applyAdaptationCapabilities(model, catalogModels));
      }
      if (!providerType) return [];

      const query = modelSearchQuery.trim();
      const sourceModels = isUsingCatalogFallback
        ? catalogModels
        : (liveModels ?? []);
      const adaptedSourceModels = sourceModels.map(model =>
        applyAdaptationCapabilities(model, catalogModels),
      );
      const sortedSourceModels = [...adaptedSourceModels].sort(
        (left, right) =>
          Number(!matchCatalogModel(catalogModels, left.modelId)) -
          Number(!matchCatalogModel(catalogModels, right.modelId)),
      );
      const visibleModels =
        query.length > 0
          ? sortedSourceModels
          : isUsingCatalogFallback
            ? sortedSourceModels
            : sortedSourceModels.slice(0, DEFAULT_PROVIDER_MODELS_LIMIT);
      const merged = new Map<string, ByokCatalogModel>();
      visibleModels.forEach(model => merged.set(model.modelId, model));
      selectedSearchModels.forEach(model =>
        merged.set(model.modelId, applyAdaptationCapabilities(model, catalogModels)),
      );
      if (customSearchModel && !merged.has(customSearchModel.modelId)) {
        merged.set(
          customSearchModel.modelId,
          applyAdaptationCapabilities(customSearchModel, catalogModels),
        );
      }
      return Array.from(merged.values());
    }, [
      isEditing,
      provider,
      editingModelKey,
      providerType,
      apiKey,
      modelSearchQuery,
      liveModels,
      isUsingCatalogFallback,
      selectedCatalog?.models,
      customSearchModel,
      selectedSearchModels,
    ]);

    const handleToggleModel = useCallback((modelId: string, model?: ByokCatalogModel) => {
      setSelectedModelIds(prev => {
        const isSelected = prev.includes(modelId);
        if (isSelected) {
          setSelectedSearchModels(searchModels => searchModels.filter(m => m.modelId !== modelId));
          return prev.filter(id => id !== modelId);
        }
        if (model) {
          setSelectedSearchModels(searchModels => {
            if (searchModels.some(m => m.modelId === model.modelId)) return searchModels;
            return [...searchModels, model];
          });
        }
        return [...prev, modelId];
      });
    }, []);

    const handleToggleAllModels = useCallback(
      (nextSelected: boolean, models: ByokCatalogModel[]) => {
        const modelIds = models.map(model => model.modelId);
        if (!modelIds.length) return;

        setSelectedModelIds(prev => {
          if (!nextSelected) {
            setSelectedSearchModels(searchModels =>
              searchModels.filter(model => !modelIds.includes(model.modelId)),
            );
            return prev.filter(modelId => !modelIds.includes(modelId));
          }

          setSelectedSearchModels(searchModels => {
            const merged = new Map(searchModels.map(model => [model.modelId, model]));
            models.forEach(model => merged.set(model.modelId, model));
            return Array.from(merged.values());
          });
          const next = new Set(prev);
          modelIds.forEach(modelId => next.add(modelId));
          return effectiveModels.map(model => model.modelId).filter(modelId => next.has(modelId));
        });
      },
      [disabledModelIds, effectiveModels],
    );

    const handleSubmit = async () => {
      if (!providerType || selectedModelIds.length === 0) return;
      setIsSubmitting(true);
      try {
        const catalogModels = selectedCatalog?.models ?? [];
        const basicAdaptationModelIds = getBasicAdaptationModelIds(
          effectiveModels,
          catalogModels,
        );
        await onSubmit({
          id: provider?.id,
          type: providerType,
          apiKey: apiKey.trim(),
          modelIds: selectedModelIds,
          models: effectiveModels
            .filter(model => selectedModelIds.includes(model.modelId))
            .map(model =>
              basicAdaptationModelIds.has(model.modelId)
                ? applyBasicAdaptationCapabilities(model)
                : { ...model, isBasicAdaptation: undefined },
            ),
          baseUrl: allowCustomBaseUrl
            ? customBaseUrl.trim() || undefined
            : selectedCatalog?.defaultBaseUrl || undefined,
        });
      } finally {
        setIsSubmitting(false);
      }
    };

    const isValidating = validationStatus === 'validating';
    const isValid = !!providerType && selectedModelIds.length > 0;
    const handleProviderChange = (selected: ByokProviderType) => {
      setProviderType(selected);
      setSelectedModelIds([]);
      const nextCatalog = catalog.find(item => item.type === selected);
      setCustomBaseUrl(nextCatalog?.defaultBaseUrl ?? '');
    };
    const handleApiKeyChange = (value: string) => {
      setApiKey(value);
      if (!isEditing && !providerType) {
        const detected = detectProviderFromKey(value, catalog);
        if (detected) handleProviderChange(detected);
      }
    };

    return (
      <Modal
        data-testid='api-key-modal'
        isOpen={isOpen}
        onOpenChange={open => !open && onClose()}
        header={isEditing ? t`Edit model` : t`Add model`}
        confirmText={t`Save`}
        cancelText={t`Cancel`}
        onConfirm={handleSubmit}
        onCancel={onClose}
        showCloseButton
        className='w-[400px] max-w-[calc(100vw-24px)] rounded-[12px]'
        cancelButtonProps={{ variant: 'outline' }}
        confirmButtonProps={{
          variant: 'brand',
          isDisabled: !isValid || isDisabled || isValidating,
          isLoading: isSubmitting || isValidating,
        }}
      >
        <ApiKeyModalFields
          state={{
            disabledReason,
            catalog,
            providerType,
            isDisabled,
            isEditing,
            selectedCatalog,
            apiKey,
            validationStatus,
            validationError,
            effectiveModels,
            selectedModelIds,
            disabledModelIds,
            isLoadingModels,
            isUsingCatalogFallback,
            modelsError,
            allowCustomBaseUrl,
            customBaseUrl,
            onProviderChange: handleProviderChange,
            onApiKeyChange: handleApiKeyChange,
            onToggleModel: handleToggleModel,
            onToggleAllModels: handleToggleAllModels,
            onModelSearchChange: setModelSearchQuery,
            onCustomBaseUrlChange: setCustomBaseUrl,
          }}
        />
      </Modal>
    );
  },
);

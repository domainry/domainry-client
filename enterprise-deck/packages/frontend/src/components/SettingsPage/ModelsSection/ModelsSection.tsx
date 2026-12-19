import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { OverlayScroll, Tooltip } from '@verdent/design';
import { PlusAddIcon } from '@verdent/design/icons';
import { Button, Message } from '@verdent/design/v2';
import { ByokProviderConfig, ByokSaveProviderInput } from '@verdent/main/types';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { toastController } from '@/components/Toast';
import {
  type ModelSettingsTab,
  type ModelSettingsTabInput,
  normalizeModelSettingsTab,
} from '@/utils/modelSettingsTab';
import { appController } from '../../../models/AppController';
import { enterpriseIdentityModel } from '../../../models/EnterpriseIdentityModel';
import { telemetryService } from '../../../services/TelemetryService';
import { CatalogTabs } from '../../Sidebar/CatalogTabs';
import { ApiKeyModal } from './ApiKeyModal';
import { ByokSubagentGuidance } from './ByokSubagentGuidance';
import { buildByokDeleteModelTelemetryEvent, buildByokTelemetryEvent } from './byokTelemetry';
import { CliAgentModal } from './CliAgentModal';
import { ConfigureModelsTab } from './ConfigureModelsTab';
import { EnterpriseModelsSection } from './EnterpriseModelsSection';
import { ModelServerModal } from './ModelServerModal';

interface ModelsSectionProps {
  initialTab?: ModelSettingsTabInput;
  initialAction?: 'add-api-key';
  entryToken?: number;
}

interface ModelsSectionHeaderProps {
  activeTab: ModelSettingsTab;
  enterpriseManaged: boolean;
  isTeamContext: boolean;
  byokVisible: boolean;
  isAddApiKeyDisabled: boolean;
  addApiKeyDisabledReason: string | null | undefined;
  tabDescription: ReactNode;
  onTabChange: (tab: ModelSettingsTab) => void;
  onOpenCreateModal: () => void;
  onOpenCliAgentSection: () => void;
}

function ModelsSectionHeader(props: ModelsSectionHeaderProps) {
  const {
    activeTab,
    enterpriseManaged,
    isTeamContext,
    byokVisible,
    isAddApiKeyDisabled,
    addApiKeyDisabledReason,
    tabDescription,
    onTabChange,
    onOpenCreateModal,
    onOpenCliAgentSection,
  } = props;
  const addApiKeyButton = (
    <div className='shrink-0'>
      <Button
        aria-label={t`Add API key`}
        data-testid='settings-models-add-api-key-button'
        size='md'
        variant='brand'
        onPress={onOpenCreateModal}
        isDisabled={isAddApiKeyDisabled}
        endContent={<PlusAddIcon size={14} />}
      >
        {isTeamContext ? <Trans>Model</Trans> : t`模型服务`}
      </Button>
    </div>
  );

  return (
    <div className='flex flex-none flex-col'>
      <div className='flex flex-wrap items-center justify-between gap-4'>
        <CatalogTabs
          tabs={
            enterpriseManaged
              ? (['api-keys'] as const)
              : (['api-keys', 'cli-agents'] as const)
          }
          active={activeTab}
          onChange={onTabChange}
          labels={{
            'api-keys': enterpriseManaged ? (
              <Trans>Models</Trans>
            ) : isTeamContext ? (
              <Trans>Team API keys</Trans>
            ) : (
              <Trans>Models</Trans>
            ),
            'cli-agents': <Trans>CLI agents</Trans>,
          }}
          className='w-fit [&>div]:!flex-none [&_button]:!px-[20px]'
        />

        {!enterpriseManaged && activeTab === 'api-keys' && byokVisible && (
          <div className='flex flex-wrap items-center gap-2'>
            {isAddApiKeyDisabled && addApiKeyDisabledReason ? (
              <Tooltip placement='left' content={addApiKeyDisabledReason}>
                {addApiKeyButton}
              </Tooltip>
            ) : (
              addApiKeyButton
            )}
          </div>
        )}

        {!enterpriseManaged && activeTab === 'cli-agents' && (
          <div className='flex flex-wrap items-center gap-2'>
            <Tooltip placement='left' content={t`Click to add a CLI agent`}>
              <div className='shrink-0'>
                <Button
                  aria-label={t`Add CLI agent`}
                  data-testid='settings-models-add-cli-agent-button'
                  size='md'
                  variant='brand'
                  onPress={onOpenCliAgentSection}
                  endContent={<PlusAddIcon size={14} />}
                >
                  <Trans>CLI agent</Trans>
                </Button>
              </div>
            </Tooltip>
          </div>
        )}
      </div>

      {tabDescription && (
        <div className='mt-[24px] flex flex-col items-start gap-[2px] text-left'>
          {tabDescription}
        </div>
      )}
    </div>
  );
}

export const ModelsSection = observer(function ModelsSection({
  initialTab,
  initialAction,
  entryToken,
}: ModelsSectionProps) {
  useLingui();
  const [activeTab, setActiveTab] = useState<ModelSettingsTab>(
    normalizeModelSettingsTab(initialTab),
  );
  const [cliAgentFocusToken, setCliAgentFocusToken] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState<ByokProviderConfig | null>(null);
  const [editingModelKey, setEditingModelKey] = useState<string | null>(null);
  const [isCliAgentModalOpen, setIsCliAgentModalOpen] = useState(false);
  const [enterpriseIdentityLoaded, setEnterpriseIdentityLoaded] = useState(
    enterpriseIdentityModel.state !== null,
  );
  const [enterpriseModelsLoading, setEnterpriseModelsLoading] = useState(false);
  const [enterpriseModelsError, setEnterpriseModelsError] = useState<string | null>(null);
  const byokVisible = appController.user.canSeeByok;
  const byokEnabled = appController.user.canUseByok;
  const byokDisabledReason = appController.user.byokUnavailableReason;
  const isTeamContext = appController.user.currentContext.type === 'team';
  const isAddApiKeyDisabled = !byokEnabled;
  const addApiKeyDisabledReason = byokDisabledReason;
  const enterpriseState = enterpriseIdentityModel.state;
  const enterpriseManaged = Boolean(enterpriseState?.origin);
  const enterpriseCanLoadModels = enterpriseState?.status === 'signed_in';
  const enterpriseModels = appController.agentModels.filter(model =>
    model.providerConfigId?.startsWith('enterprise:'),
  );
  const enableAutoValue = appController.settings?.managerModels?.workerMode === 'manual' ? 0 : 1;
  const tabDescription =
    enterpriseManaged ? (
      <p className='text-[12px] leading-[18px] text-black-clear-65-v2'>
        <Trans>
          Models are loaded from Verdent Enterprise. Model routes, credentials, and access
          policies are managed by your Enterprise administrator.
        </Trans>
      </p>
    ) : activeTab === 'cli-agents' ? (
      <p className='text-[12px] leading-[18px] text-black-clear-65-v2'>
        <Trans>
          Configure local CLI agents here. Verdent only launches the CLI and bridges chat events;
          provider authentication stays in the local agent environment.
        </Trans>
      </p>
    ) : activeTab === 'api-keys' && byokVisible ? (
      byokEnabled ? (
        <ByokSubagentGuidance
          className='text-[12px] leading-[18px] text-black-clear-65-v2'
          idPrefix='byok-configure-models-'
        />
      ) : byokDisabledReason ? (
        <p className='text-[12px] leading-[18px] text-black-clear-65-v2'>
          {byokDisabledReason}
        </p>
      ) : null
    ) : null;

  useEffect(() => {
    setActiveTab(normalizeModelSettingsTab(initialTab));
  }, [initialTab]);
  const allowByokBaseUrl =
    true;
  const allowByokCustomModel =
    true;

  useEffect(() => {
    let active = true;
    void enterpriseIdentityModel
      .load({ force: true, refreshSignedOut: true })
      .catch(caught => {
        if (!active) return;
        setEnterpriseModelsError(
          caught instanceof Error ? caught.message : t`Unable to load Enterprise settings`,
        );
      })
      .finally(() => {
        if (active) setEnterpriseIdentityLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshEnterpriseModels = useCallback(async () => {
    if (!enterpriseCanLoadModels) return;
    setEnterpriseModelsLoading(true);
    setEnterpriseModelsError(null);
    try {
      await appController.refreshManagedAgentModels();
    } catch (caught) {
      setEnterpriseModelsError(
        caught instanceof Error ? caught.message : t`Unable to load Enterprise models`,
      );
    } finally {
      setEnterpriseModelsLoading(false);
    }
  }, [enterpriseCanLoadModels]);

  useEffect(() => {
    if (!enterpriseIdentityLoaded) return;
    if (enterpriseManaged) {
      setActiveTab('api-keys');
      void refreshEnterpriseModels();
    }
  }, [enterpriseIdentityLoaded, enterpriseManaged, refreshEnterpriseModels]);

  useEffect(() => {
    if (!enterpriseIdentityLoaded || enterpriseManaged) return;
    const refreshes: Promise<unknown>[] = [
      appController.refreshByokCatalog(),
      appController.refreshAgentModelsForSelector(),
    ];
    void Promise.all(refreshes);
  }, [
    activeTab,
    byokVisible,
    enterpriseIdentityLoaded,
    enterpriseManaged,
    isTeamContext,
  ]);

  const handleOpenCreateModal = useCallback(() => {
    if (!byokEnabled || enterpriseManaged) return;

    setEditingProvider(null);
    setEditingModelKey(null);
    setValidationStatus('idle');
    setValidationError(undefined);
    setIsModalOpen(true);
  }, [byokEnabled, enterpriseManaged]);

  const handledAddApiKeyEntryTokenRef = useRef<number | null>(null);
  useEffect(() => {
    if (!enterpriseIdentityLoaded || enterpriseManaged || initialAction !== 'add-api-key') return;

    const actionEntryToken = entryToken ?? 0;
    if (handledAddApiKeyEntryTokenRef.current === actionEntryToken) return;
    handledAddApiKeyEntryTokenRef.current = actionEntryToken;

    setActiveTab('api-keys');
    handleOpenCreateModal();
  }, [enterpriseIdentityLoaded, enterpriseManaged, entryToken, handleOpenCreateModal, initialAction]);

  const handleOpenCliAgentSection = () => {
    if (enterpriseManaged) return;
    setIsCliAgentModalOpen(true);
  };

  const handleOpenEditModal = (provider: ByokProviderConfig, modelKey: string) => {
    if (!byokEnabled) return;
    setEditingProvider(provider);
    setEditingModelKey(modelKey);
    setValidationStatus('idle');
    setValidationError(undefined);
    setIsModalOpen(true);
  };

  const handleDeleteProvider = async (providerId: string) => {
    if (!byokEnabled) return;
    await appController.deleteByokProvider(providerId);
    toastController.success({
      title: t`Deleted`,
      description: t`API key removed`,
    });
  };

  const handleDeleteModel = async (providerId: string, modelKey: string) => {
    if (!byokEnabled) return;
    const provider = appController.byokProviders.find(item => item.id === providerId);
    await appController.deleteByokModel(providerId, modelKey);
    if (provider) {
      const telemetryEvent = buildByokDeleteModelTelemetryEvent({
        provider,
        modelKey,
        enableAutoValue,
        ecoModeEnabled: false,
      });
      telemetryService.log(telemetryEvent.entry, telemetryEvent.action);
    }
    toastController.success({
      title: t`Deleted`,
      description: t`Model removed`,
    });
  };

  const [validationStatus, setValidationStatus] = useState<
    'idle' | 'validating' | 'valid' | 'invalid'
  >('idle');
  const [validationError, setValidationError] = useState<string | undefined>();

  const handleSaveProvider = async (input: ByokSaveProviderInput) => {
    if (!byokEnabled) return;
    setValidationStatus('validating');
    setValidationError(undefined);
    const isEditing = Boolean(input.id);
    const providers = await appController.saveByokProvider(input);
    const providerId = input.id ?? providers.at(-1)?.id;
    let result: { valid: boolean; error?: string } = { valid: false };
    if (input.autoDiscoverModels) {
      result = { valid: true };
    } else if (providerId) {
      result = await appController.validateByokProvider(providerId);
    }
    if (result.valid) {
      const savedProvider = appController.byokProviders.find(provider => provider.id === providerId);
      if (savedProvider) {
        const telemetryEvent = buildByokTelemetryEvent({
          provider: savedProvider,
          isEditing,
          enableAutoValue,
          ecoModeEnabled: false,
        });
        telemetryService.log(telemetryEvent.entry, telemetryEvent.action);
      }
      setIsModalOpen(false);
      setValidationStatus('idle');
      Message.success(t`Model saved successfully`);
    } else {
      setValidationStatus('invalid');
      setValidationError(result.error);
      if (providerId && !input.id) {
        await appController.deleteByokProvider(providerId);
      }
      return;
    }

    requestAnimationFrame(() => {
      document
        .getElementById('api-key-section')
        ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  if (!enterpriseIdentityLoaded) {
    return (
      <div className='flex h-full items-center justify-center text-sm text-black-clear-45-v2'>
        <Trans>Loading model settings…</Trans>
      </div>
    );
  }

  return (
    <div
      className={`flex h-full min-h-0 flex-col ${tabDescription ? 'gap-4' : 'gap-6'}`}
    >
      <ModelsSectionHeader
        activeTab={activeTab}
        addApiKeyDisabledReason={addApiKeyDisabledReason}
        byokVisible={!enterpriseManaged && byokVisible}
        enterpriseManaged={enterpriseManaged}
        isAddApiKeyDisabled={isAddApiKeyDisabled}
        isTeamContext={isTeamContext}
        tabDescription={tabDescription}
        onOpenCliAgentSection={handleOpenCliAgentSection}
        onOpenCreateModal={handleOpenCreateModal}
        onTabChange={setActiveTab}
      />

      <OverlayScroll
        mode='thin'
        options={{ overflow: { y: 'scroll', x: 'hidden' } }}
        className='min-h-0 flex-1 overflow-y-auto'
      >
        {enterpriseManaged ? (
          <EnterpriseModelsSection
            models={enterpriseModels}
            origin={enterpriseState?.origin}
            canLoadModels={enterpriseCanLoadModels}
            loading={enterpriseModelsLoading}
            error={enterpriseModelsError ?? enterpriseState?.error ?? null}
            onRefresh={() => void refreshEnterpriseModels()}
          />
        ) : (
          <ConfigureModelsTab
            activeTab={activeTab}
            onOpenEditModal={handleOpenEditModal}
            onDeleteProvider={handleDeleteProvider}
            onDeleteModel={handleDeleteModel}
            cliAgentFocusToken={cliAgentFocusToken}
          />
        )}
      </OverlayScroll>

      {!enterpriseManaged && ((!editingProvider || editingProvider.autoDiscoverModels) ? <ModelServerModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleSaveProvider}
        provider={editingProvider}
        catalog={appController.byokCatalog}
        isDisabled={!byokEnabled}
      /> : <ApiKeyModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleSaveProvider}
        provider={editingProvider}
        editingModelKey={editingModelKey}
        catalog={appController.byokCatalog}
        isDisabled={!byokEnabled}
        disabledReason={byokDisabledReason}
        validationStatus={validationStatus}
        validationError={validationError}
        allowCustomBaseUrl={allowByokBaseUrl}
        allowCustomModel={allowByokCustomModel}
      />)}

      {!enterpriseManaged && <CliAgentModal
        isOpen={isCliAgentModalOpen}
        onClose={() => setIsCliAgentModalOpen(false)}
        onAgentAdded={() => {
          setActiveTab('cli-agents');
          setCliAgentFocusToken(value => value + 1);
        }}
      />}


    </div>
  );
});

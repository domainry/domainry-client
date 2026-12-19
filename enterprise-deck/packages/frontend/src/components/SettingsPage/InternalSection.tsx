import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  Chip,
  cn,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from '@verdent/design';
import { TrashIcon } from '@verdent/design/icons';
import { Button, IconButton, Input, Switch, Textarea } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';

import { appController } from '../../models/AppController';

import { ipcService } from '../../services/IPCService';
import { CatalogTabs } from '../Sidebar/CatalogTabs';
import { AbParamsSection } from './AbParamsSection';
import {
  SettingsCard,
  SettingsCardDivider,
  SettingsCardRow,
  SettingsGroup,
  settingsCatalogTabsClassName,
  settingsInputClassNames,
} from './SettingsComponents';
import type { SettingsPageViewModel } from './SettingsPageViewModel';

type AppChannel = 'alpha' | 'beta' | 'enterprise' | 'prod' | 'dev';

// Storage channels exclude 'prod' - external DB is not allowed on prod
type StorageChannel = 'alpha' | 'beta' | 'enterprise' | 'dev';

interface StorageConfig {
  customDbDir?: string;
  customLogDir?: string;
  customLogsDir?: string;
  customVerdentDir?: string;
  customWorkspaceDir?: string;
}

interface StorageByChannel {
  alpha?: StorageConfig;
  beta?: StorageConfig;
  enterprise?: StorageConfig;
  dev?: StorageConfig;
}

const DEFAULT_EXTERNAL_DB_CONFIG: StorageConfig = {
  customDbDir: '~/verdent-debug/db',
  customLogsDir: '~/verdent-debug/logs',
  customVerdentDir: '~/verdent-debug/.verdent',
  customWorkspaceDir: '~/verdent-debug/workspace',
};

const CHANNEL_LABELS: Record<StorageChannel, string> = {
  dev: 'Dev (local)',
  alpha: 'Alpha',
  beta: 'Beta',
  enterprise: 'Enterprise',
};

const STAGE_TABS = ['prod', 'fenji', 'dev'] as const;
const MEMORY_LEVEL_TABS = ['1', '2', '3'] as const;

// Cache for app channel
let cachedAppChannel: AppChannel | null = null;

/**
 * Get storage config for the current channel from settings
 * This is used by benchmark to include in metadata
 * Returns null for prod channel since external DB is not allowed on prod
 */
export function getStorageConfigForCurrentChannel(): StorageConfig | null {
  const storageByChannel = appController.settings?.internal?.storageByChannel as
    | StorageByChannel
    | undefined;
  if (!storageByChannel || !cachedAppChannel) {
    return null;
  }
  // External DB is not available on prod channel
  if (cachedAppChannel === 'prod') {
    return null;
  }
  return storageByChannel[cachedAppChannel] ?? null;
}

/**
 * Initialize channel cache - call this at app startup
 */
export async function initAppChannel(): Promise<void> {
  cachedAppChannel = await ipcService.client.getAppChannel();
}

interface InternalSectionProps {
  settingsPageVM: SettingsPageViewModel;
}

export const InternalSection = observer(({ settingsPageVM }: InternalSectionProps) => {
  useLingui();
  const { settings } = appController;
  const stage = settings.internal?.stage || 'prod';
  const debugMode = settings.internal?.debugMode || false;
  const rawTab = settings.internal?.rawTab || false;
  const llmProxy = settings.internal?.llmProxy || '';
  const unlockManagerModelSelection = settings.internal?.unlockManagerModelSelection || false;
  const enableBetaCliAgents = settings.internal?.enableBetaCliAgents || false;
  const managerInternalCmd = settings.internal?.managerInternalCmd || false;
  const memoryEnhancementLevel = settings.internal?.memoryEnhancementLevel ?? 3;
  const enableCacheSafeForkCompression =
    settings.internal?.enableCacheSafeForkCompression === true;

  // External DB state - stored in config.json by channel
  const [currentChannel, setCurrentChannel] = useState<AppChannel>('dev');
  const [isExternalDbModalOpen, setIsExternalDbModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<StorageChannel>('dev');
  const [externalDbConfig, setExternalDbConfig] = useState(
    JSON.stringify(DEFAULT_EXTERNAL_DB_CONFIG, null, 2),
  );

  // Get current channel on mount and cache it
  useEffect(() => {
    ipcService.client.getAppChannel().then((channel: AppChannel) => {
      setCurrentChannel(channel);
      cachedAppChannel = channel;
    });
  }, []);

  // Get storage config by channel from settings
  const storageByChannel = (settings.internal?.storageByChannel ?? {}) as StorageByChannel;

  const getChannelConfig = (channel: StorageChannel): StorageConfig | undefined => {
    return storageByChannel[channel];
  };

  const handleOpenEditor = (channel: StorageChannel) => {
    setEditingChannel(channel);
    const existingConfig = getChannelConfig(channel);
    if (existingConfig) {
      setExternalDbConfig(JSON.stringify(existingConfig, null, 2));
    } else {
      // Use default with channel-specific paths
      const defaultConfig = {
        customDbDir: `~/verdent-${channel}/db`,
        customLogsDir: `~/verdent-${channel}/logs`,
        customVerdentDir: `~/verdent-${channel}/.verdent`,
        customWorkspaceDir: `~/verdent-${channel}/workspace`,
      };
      setExternalDbConfig(JSON.stringify(defaultConfig, null, 2));
    }
    setIsExternalDbModalOpen(true);
  };

  const handleExternalDbSave = async () => {
    // Parse JSON first
    let config: StorageConfig;
    try {
      config = JSON.parse(externalDbConfig) as StorageConfig;
    } catch {
      settingsPageVM.showErrorToast('Invalid JSON format');
      return;
    }

    // Save config separately to show accurate error message
    try {
      const newStorageByChannel: StorageByChannel = {
        ...storageByChannel,
        [editingChannel]: config,
      };
      await appController.updateInternalSettings({ storageByChannel: newStorageByChannel });
      setIsExternalDbModalOpen(false);
      settingsPageVM.showSuccessToast(
        `Storage config for ${CHANNEL_LABELS[editingChannel]} saved. Restart to apply.`,
      );
    } catch (error) {
      settingsPageVM.showErrorToast(
        error instanceof Error ? error.message : 'Failed to save config',
      );
    }
  };

  const handleClearChannelConfig = async (channel: StorageChannel) => {
    const newStorageByChannel: StorageByChannel = { ...storageByChannel };
    delete newStorageByChannel[channel];
    await appController.updateInternalSettings({ storageByChannel: newStorageByChannel });
    settingsPageVM.showSuccessToast(
      `Storage config for ${CHANNEL_LABELS[channel]} cleared. Restart to apply.`,
    );
  };

  const handleStageChange = async (targetStage: 'prod' | 'fenji' | 'dev') => {
    await appController.updateInternalSettings({ stage: targetStage });
  };

  const handleDebugModeChange = async (value: boolean) => {
    await appController.updateInternalSettings({ debugMode: value });
  };

  const handleRawTabChange = async (value: boolean) => {
    await appController.updateInternalSettings({ rawTab: value });
  };

  const handleLlmProxyChange = async (value: string) => {
    await appController.updateInternalSettings({ llmProxy: value });
  };

  const handleUnlockManagerModelSelectionChange = async (value: boolean) => {
    await appController.updateInternalSettings({ unlockManagerModelSelection: value });
  };

  const handleEnableBetaCliAgentsChange = async (value: boolean) => {
    await appController.updateInternalSettings({ enableBetaCliAgents: value });
  };

  const handleManagerInternalCmdChange = async (value: boolean) => {
    await appController.updateInternalSettings({ managerInternalCmd: value });
  };

  const handleMemoryEnhancementLevelChange = async (value: 1 | 2 | 3) => {
    await appController.updateInternalSettings({ memoryEnhancementLevel: value });
  };

  const handleEnableCacheSafeForkCompressionChange = async (value: boolean) => {
    await appController.updateInternalSettings({ enableCacheSafeForkCompression: value });
  };

  // Storage channels exclude 'prod' - external DB is not allowed on prod
  const channels: StorageChannel[] = ['dev', 'alpha', 'beta', 'enterprise'];

  return (
    <div className='w-full flex flex-col gap-6 pb-5'>
      {/* External DB Config by Channel */}
      <SettingsGroup
        title={
          <span className='flex w-full items-center justify-between'>
            <span>Storage config by channel</span>
            <Chip size='sm' variant='flat' color='success'>
              Current: {currentChannel === 'prod' ? 'Prod (N/A)' : CHANNEL_LABELS[currentChannel]}
            </Chip>
          </span>
        }
      >
        <SettingsCard className='gap-3'>
          <p className='text-[12px] leading-[18px] text-black-clear-45-v2'>
            Configure custom storage paths for each app channel. Config is read on app startup.
          </p>
          <div className='grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3'>
            {channels.map(channel => {
              const hasConfig = !!getChannelConfig(channel);
              const isCurrent = channel === currentChannel;
              return (
                <div
                  key={channel}
                  className={cn(
                    'group relative flex min-h-[104px] flex-col gap-3 rounded-[12px] border-[0.5px] p-4',
                    isCurrent
                      ? 'border-status-success-success-v2 bg-status-success-success-clear-6-v2'
                      : 'border-black-clear-8-v2 bg-white dark:bg-black-clear-4-v2',
                  )}
                >
                  <div className='flex items-center justify-between'>
                    <div className='flex items-center gap-2'>
                      <span
                        className={cn(
                          'text-[14px] font-medium leading-[22px]',
                          isCurrent
                            ? 'text-status-success-success-v2'
                            : 'text-black-clear-85-v2',
                        )}
                      >
                        {CHANNEL_LABELS[channel]}
                      </span>
                      {hasConfig && (
                        <Chip
                          size='sm'
                          variant='dot'
                          color='success'
                          classNames={{
                            base: 'border-none p-0 h-auto gap-1',
                            content: 'p-0 text-success-600 text-[10px]',
                          }}
                        >
                          Configured
                        </Chip>
                      )}
                    </div>
                    {isCurrent && (
                      <Chip size='sm' variant='flat' color='success' className='h-5 text-[10px]'>
                        Active
                      </Chip>
                    )}
                  </div>

                  <div className='mt-auto flex items-center gap-2'>
                    <Button
                      size={32}
                      className='min-w-0 flex-1'
                      variant={isCurrent ? 'brand' : 'outline'}
                      onPress={() => handleOpenEditor(channel)}
                    >
                      {hasConfig ? 'Edit config' : 'Configure'}
                    </Button>
                    {hasConfig && (
                      <IconButton
                        size={32}
                        icon={<TrashIcon />}
                        tooltip='Clear config'
                        aria-label='Clear config'
                        onPress={() => handleClearChannelConfig(channel)}
                        className='shrink-0 text-status-error-error-v2'
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </SettingsCard>
      </SettingsGroup>

      {/* External DB Modal */}
      <Modal isOpen={isExternalDbModalOpen} onClose={() => setIsExternalDbModalOpen(false)}>
        <ModalContent>
          <ModalHeader>Configure storage paths - {CHANNEL_LABELS[editingChannel]}</ModalHeader>
          <ModalBody>
            <div className='space-y-3'>
              <p className='text-sm text-foreground-500'>
                Configure custom storage paths for <strong>{CHANNEL_LABELS[editingChannel]}</strong>{' '}
                channel. Restart required after saving.
              </p>
              <Textarea
                minRows={8}
                value={externalDbConfig}
                onValueChange={setExternalDbConfig}
                classNames={{
                  input: 'font-mono text-xs',
                }}
              />
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant='secondary' onPress={() => setIsExternalDbModalOpen(false)}>
              Cancel
            </Button>
            <Button variant='brand' onPress={handleExternalDbSave}>
              Save
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Config Section */}
      <SettingsGroup title={<Trans>Configuration</Trans>}>
        <SettingsCard>
          <SettingsCardRow
            label={<Trans>Stage</Trans>}
            description={<Trans>Environment stage</Trans>}
            className='settings-card-row--stack'
          >
            <CatalogTabs
              tabs={STAGE_TABS}
              active={stage}
              onChange={handleStageChange}
              labels={{
                prod: <Trans>Prod</Trans>,
                fenji: <Trans>Fenji</Trans>,
                dev: <Trans>Dev</Trans>,
              }}
              className={settingsCatalogTabsClassName}
            />
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            label={<Trans>Debug mode</Trans>}
            description={<Trans>Enable debug mode for development</Trans>}
          >
            <Switch size='sm' isSelected={debugMode} onValueChange={handleDebugModeChange} />
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            label={<Trans>Raw tab</Trans>}
            description={<Trans>Show raw message tab in session header</Trans>}
          >
            <Switch size='sm' isSelected={rawTab} onValueChange={handleRawTabChange} />
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            label={<Trans>Unlock Manager model selection</Trans>}
            description={
              <Trans>Allow selecting any model as manager model instead of only Opus 4.6</Trans>
            }
          >
            <Switch
              size='sm'
              isSelected={unlockManagerModelSelection}
              onValueChange={handleUnlockManagerModelSelectionChange}
            />
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            label={<Trans>Enable beta CLI agents (restart required)</Trans>}
            description={<Trans>Enable scanning and model fetching for PI and OpenCode</Trans>}
          >
            <Switch
              size='sm'
              isSelected={enableBetaCliAgents}
              onValueChange={handleEnableBetaCliAgentsChange}
            />
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            label={<Trans>Manager internal commands</Trans>}
            description={
              <Trans>Enable internal verdent-manager CLI subcommands (e.g. task hook)</Trans>
            }
          >
            <Switch
              size='sm'
              isSelected={managerInternalCmd}
              onValueChange={handleManagerInternalCmdChange}
            />
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            label='Efficient compression'
            description='Saves tokens and makes compression faster.'
          >
            <Switch
              size='sm'
              isSelected={enableCacheSafeForkCompression}
              onValueChange={handleEnableCacheSafeForkCompressionChange}
            />
          </SettingsCardRow>

          <SettingsCardDivider />

          <SettingsCardRow
            label='Memory enhancement level'
            description='L1: conservative (explicit only). L2: moderate (self-judge). L3: strongest (mandatory query + cron tasks).'
            className='settings-card-row--stack'
          >
            <CatalogTabs
              tabs={MEMORY_LEVEL_TABS}
              active={String(memoryEnhancementLevel) as (typeof MEMORY_LEVEL_TABS)[number]}
              onChange={value =>
                handleMemoryEnhancementLevelChange(
                  Number(value) as Parameters<typeof handleMemoryEnhancementLevelChange>[0],
                )
              }
              labels={{ 1: 'L1', 2: 'L2', 3: 'L3' }}
              className={settingsCatalogTabsClassName}
            />
          </SettingsCardRow>

          <SettingsCardDivider />

          {/* LLM Proxy */}
          <div className='flex flex-col gap-2'>
            <div className='flex flex-col gap-0.5'>
              <div className='text-[14px] leading-[22px] text-black-clear-85-v2'>
                <Trans>LLM proxy URL</Trans>
              </div>
              <div className='text-[12px] leading-[18px] text-black-clear-45-v2'>
                <Trans>
                  Defaults to Stage configuration. This field can override the default setting
                </Trans>
              </div>
            </div>
            <Input
              type='url'
              isClearable
              value={llmProxy}
              onValueChange={handleLlmProxyChange}
              className='w-full'
              classNames={settingsInputClassNames}
            />
          </div>
        </SettingsCard>
      </SettingsGroup>

      <AbParamsSection settingsPageVM={settingsPageVM} />
    </div>
  );
});

import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import {
  buildProviderAdvancedEnvJson,
  DEFAULT_CLAUDE_CODE_CONFIG,
  getClaudeCodeProviderModelEntries,
  getClaudeCodeProviderPreset,
} from '@verdent/core/services/Configuration/claudeCodeConfig';
import { CODEX_DEFAULT_CLI_CONFIG } from '@verdent/core/services/Configuration/codexConfig';
import { OPENCODE_DEFAULT_CLI_CONFIG } from '@verdent/core/services/Configuration/openCodeConfig';
import { PI_DEFAULT_RPC_CONFIG } from '@verdent/core/services/Configuration/piConfig';
import { EditPencilIcon, PlusAddIcon, TrashIcon } from '@verdent/design/icons';
import { Button, IconButton, Input, Switch, Textarea } from '@verdent/design/v2';
import type {
  ClaudeCodeAuthStatus,
  ClaudeCodeCliConfig,
  ClaudeCodeProviderConfig,
  ClaudeCodeProviderId,
  CodexCliConfig,
  OpenCodeCliConfig,
  PiRpcConfig,
} from '@verdent/main/types';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useState } from 'react';
import { toastController } from '@/components/Toast';
import { appController } from '@/models/AppController';
import { ipcService } from '@/services/IPCService';
import { LogEntry } from '@/services/LogEntry';
import { getModelIcon } from '@/utils/modelIconMapping';
import { ModelsConfigCard } from '../ModelsConfigCard';
import {
  isChildModelToggleDisabled,
  toggleChildModelWithParent,
} from '../parentChildModelToggle';
import { ClaudeCodeAddModelModal } from './ClaudeCodeAddModelModal';
import {
  AdvancedSettings,
  CODE_TEXTAREA_CLASS_NAMES,
  createCliAgentSettingsError,
  deleteCliAgent,
  getAgentModelsByPrefix,
  INPUT_CLASS_NAMES,
  logByoaTelemetry,
  ModelToggleGrid,
  stringifyEnv,
  TEXTAREA_CLASS_NAMES,
  updateCliAgentEnabled,
} from './shared';

export const CodexCliAgentCard = observer(function CodexCliAgentCard() {
  const config = useMemo(
    () =>
      ({
        ...CODEX_DEFAULT_CLI_CONFIG,
        ...(appController.settings?.cliAgents?.codex ?? {}),
        models: {
          ...CODEX_DEFAULT_CLI_CONFIG.models,
          ...(appController.settings?.cliAgents?.codex?.models ?? {}),
        },
      }) satisfies CodexCliConfig,
    [appController.settings?.cliAgents?.codex],
  );
  const models = useMemo(
    () => getAgentModelsByPrefix(appController.agentModels ?? [], 'codex/'),
    [appController.agentModels],
  );
  const [enabled, setEnabled] = useState(config.enabled);
  const [command, setCommand] = useState(config.command);
  const [envText, setEnvText] = useState(stringifyEnv(config.env));
  const [saving, setSaving] = useState(false);
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);

  useEffect(() => {
    setEnabled(config.enabled);
    setCommand(config.command);
    setEnvText(stringifyEnv(config.env));
  }, [config]);

  const handleEnabledChange = async (value: boolean) => {
    const previousValue = enabled;
    setEnabled(value);
    setSaving(true);
    try {
      await updateCliAgentEnabled('codex', value, config);
    } catch (error) {
      setEnabled(previousValue);
      toastController.error(
        createCliAgentSettingsError(
          error instanceof Error ? error.message : t`Unable to update Codex settings.`,
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    let parsedEnv: Record<string, string> = {};
    try {
      parsedEnv = envText.trim() ? (JSON.parse(envText) as Record<string, string>) : {};
    } catch {
      toastController.error({
        title: t`Invalid CLI agent settings`,
        description: t`Environment overrides must be valid JSON.`,
      });
      return false;
    }

    const nextCommand = command.trim();
    if (!nextCommand) {
      toastController.error({
        title: t`Invalid CLI agent settings`,
        description: t`Command is required.`,
      });
      return false;
    }

    setSaving(true);
    try {
      await appController.updateSettings({
        cliAgents: {
          codex: {
            ...config,
            transport: 'appServer',
            command: nextCommand,
            env: parsedEnv,
            enabled,
          },
        },
      });
      logByoaTelemetry(LogEntry.modelsAction, 'save_byoa_settings', 'codex', 'codex/default');
      toastController.success({
        title: t`CLI agent settings saved`,
        description: t`Codex configuration has been updated.`,
      });
      return true;
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAgent = async () => {
    setSaving(true);
    try {
      await deleteCliAgent('codex');
      toastController.success({
        title: t`Codex removed`,
        description: t`Codex configuration has been deleted.`,
      });
    } catch (error) {
      toastController.error({
        title: t`Failed to remove Codex`,
        description:
          error instanceof Error ? error.message : t`Unable to delete Codex configuration.`,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModelsConfigCard
      title={t`Codex`}
      icon='codex'
      actions={
        <IconButton
          size='sm'
          icon={<TrashIcon />}
          tooltip={t`Delete all`}
          className='text-black-clear-65-v2'
          onPress={() => void handleDeleteAgent()}
          isDisabled={saving}
        />
      }
      persistentActions={
        <div className='flex items-center gap-[14px]'>
          <AdvancedSettings
            isOpen={isAdvancedOpen}
            idPrefix='cli-agent-codex-'
            onOpenChange={setIsAdvancedOpen}
            onSave={handleSave}
            isSaving={saving}
          >
            <div className='flex flex-col gap-2'>
              <label
                className='text-[13px] font-medium leading-5 text-black-clear-100-v2'
                data-testid='cli-agent-cards-label-command'
              >
                <Trans>Command</Trans>
              </label>
              <Input
                value={command}
                onValueChange={setCommand}
                placeholder='codex'
                classNames={INPUT_CLASS_NAMES}
              />
            </div>
            <div className='flex flex-col gap-2'>
              <label
                className='text-[13px] font-medium leading-5 text-black-clear-100-v2'
                data-testid='cli-agent-cards-label-environment-overrides-json'
              >
                <Trans>Environment overrides (JSON)</Trans>
              </label>
              <Textarea
                value={envText}
                onValueChange={setEnvText}
                minRows={5}
                placeholder='{}'
                classNames={CODE_TEXTAREA_CLASS_NAMES}
              />
            </div>
          </AdvancedSettings>
          <Switch
            size='sm'
            color='success'
            isDisabled={saving}
            isSelected={enabled}
            onValueChange={value => void handleEnabledChange(value)}
          />
        </div>
      }
      contentClassName='flex flex-col gap-3'
    >
      <ModelToggleGrid agentKey='codex' models={models} disabled={!enabled} baseConfig={config} />
    </ModelsConfigCard>
  );
});

export const ClaudeCodeCliAgentCard = observer(function ClaudeCodeCliAgentCard() {
  const config = useMemo(
    () =>
      ({
        ...DEFAULT_CLAUDE_CODE_CONFIG,
        ...(appController.settings?.cliAgents?.claudeCode ?? {}),
        args: [
          ...(appController.settings?.cliAgents?.claudeCode?.args ??
            DEFAULT_CLAUDE_CODE_CONFIG.args),
        ],
        env: {
          ...(DEFAULT_CLAUDE_CODE_CONFIG.env ?? {}),
          ...(appController.settings?.cliAgents?.claudeCode?.env ?? {}),
        },
        provider:
          appController.settings?.cliAgents?.claudeCode?.provider ??
          DEFAULT_CLAUDE_CODE_CONFIG.provider,
        authMode:
          appController.settings?.cliAgents?.claudeCode?.authMode ??
          DEFAULT_CLAUDE_CODE_CONFIG.authMode,
        activeProviders: appController.settings?.cliAgents?.claudeCode?.activeProviders ?? [],
        providerConfigs:
          appController.settings?.cliAgents?.claudeCode?.providerConfigs ?? undefined,
        models: {
          ...DEFAULT_CLAUDE_CODE_CONFIG.models,
          ...(appController.settings?.cliAgents?.claudeCode?.models ?? {}),
        },
      }) satisfies ClaudeCodeCliConfig,
    [appController.settings?.cliAgents?.claudeCode],
  );

  const activeProviders = useMemo(() => config.activeProviders ?? [], [config.activeProviders]);

  const [enabled, setEnabled] = useState(config.enabled);
  const [command, setCommand] = useState(config.command);
  const [envText, setEnvText] = useState(stringifyEnv(config.env));
  const [saving, setSaving] = useState(false);
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingProviderId, setEditingProviderId] = useState<ClaudeCodeProviderId | null>(null);
  const [authStatuses, setAuthStatuses] = useState<
    Partial<Record<ClaudeCodeProviderId, ClaudeCodeAuthStatus>>
  >({});

  useEffect(() => {
    setEnabled(config.enabled);
    setCommand(config.command);
    setEnvText(stringifyEnv(config.env));
  }, [config]);

  useEffect(() => {
    let cancelled = false;

    if (activeProviders.length === 0) {
      setAuthStatuses({});
      return () => {
        cancelled = true;
      };
    }

    void Promise.all(
      activeProviders.map(
        async providerId =>
          [providerId, await ipcService.claudeCode.getAuthStatus(providerId)] as const,
      ),
    )
      .then(entries => {
        if (!cancelled) {
          setAuthStatuses(
            Object.fromEntries(entries) as Partial<
              Record<ClaudeCodeProviderId, ClaudeCodeAuthStatus>
            >,
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuthStatuses({});
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeProviders, config.providerConfigs]);

  const handleEnabledChange = async (value: boolean) => {
    const previousValue = enabled;
    setEnabled(value);
    setSaving(true);
    try {
      await updateCliAgentEnabled('claudeCode', value, config);
    } catch (error) {
      setEnabled(previousValue);
      toastController.error(
        createCliAgentSettingsError(
          error instanceof Error ? error.message : t`Unable to update Claude Code settings.`,
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    let parsedEnv: Record<string, string> = {};
    try {
      parsedEnv = envText.trim() ? (JSON.parse(envText) as Record<string, string>) : {};
    } catch {
      toastController.error({
        title: t`Invalid CLI agent settings`,
        description: t`Environment overrides must be valid JSON.`,
      });
      return false;
    }

    const nextCommand = command.trim();
    if (!nextCommand) {
      toastController.error({
        title: t`Invalid CLI agent settings`,
        description: t`Command is required.`,
      });
      return false;
    }

    setSaving(true);
    try {
      await appController.updateSettings({
        cliAgents: {
          claudeCode: {
            ...config,
            transport: 'agentSdk',
            command: nextCommand,
            env: parsedEnv,
            enabled,
          },
        },
      });
      await appController.refreshAgentModels();
      logByoaTelemetry(
        LogEntry.modelsAction,
        'save_byoa_settings',
        'claudeCode',
        'claudecode/default',
      );
      toastController.success({
        title: t`CLI agent settings saved`,
        description: t`Claude Code configuration has been updated.`,
      });
      return true;
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveProvider = async (providerId: ClaudeCodeProviderId) => {
    setSaving(true);
    try {
      await ipcService.claudeCode.clearApiKey(providerId);

      const nextActiveProviders = activeProviders.filter(p => p !== providerId);
      const nextProviderConfigs = { ...(config.providerConfigs ?? {}) };
      const nextModels = Object.fromEntries(
        Object.entries(config.models ?? {}).filter(
          ([modelId]) => !modelId.startsWith(`${providerId}/`),
        ),
      );
      delete nextProviderConfigs[providerId];

      await appController.updateSettings({
        cliAgents: {
          claudeCode: {
            activeProviders: nextActiveProviders,
            provider: nextActiveProviders[0] ?? DEFAULT_CLAUDE_CODE_CONFIG.provider,
            providerConfigs: nextProviderConfigs,
            models: nextModels,
          },
        },
      });

      await appController.refreshAgentModels();

      toastController.success({
        title: t`Provider removed`,
        description: t`${getClaudeCodeProviderPreset(providerId).label} has been removed.`,
      });
    } catch (error) {
      toastController.error({
        title: t`Failed to remove provider`,
        description:
          error instanceof Error ? error.message : t`Unable to remove provider configuration.`,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAgent = async () => {
    setSaving(true);
    try {
      for (const providerId of activeProviders) {
        await ipcService.claudeCode.clearApiKey(providerId);
      }

      await deleteCliAgent('claudeCode');

      toastController.success({
        title: t`Claude Code removed`,
        description: t`Claude Code configuration has been deleted.`,
      });
    } catch (error) {
      toastController.error({
        title: t`Failed to remove Claude Code`,
        description:
          error instanceof Error ? error.message : t`Unable to delete Claude Code configuration.`,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ModelsConfigCard
        title={t`Claude Code`}
        icon='claude'
        actions={
          <IconButton
            size='sm'
            icon={<TrashIcon />}
            tooltip={t`Delete all`}
            className='text-black-clear-65-v2'
            onPress={() => void handleDeleteAgent()}
            isDisabled={saving}
          />
        }
        persistentActions={
          <div className='flex items-center gap-[14px]'>
            <AdvancedSettings
              isOpen={isAdvancedOpen}
              idPrefix='cli-agent-providers-card-'
              onOpenChange={setIsAdvancedOpen}
              onSave={handleSave}
              isSaving={saving}
            >
              <div className='flex flex-col gap-2'>
                <label
                  className='text-[13px] font-medium leading-5 text-black-clear-100-v2'
                  data-testid='cli-agent-cards-label-command-2'
                >
                  <Trans>Command</Trans>
                </label>
                <Input
                  value={command}
                  onValueChange={setCommand}
                  placeholder='claude'
                  classNames={INPUT_CLASS_NAMES}
                />
              </div>
              <div className='flex flex-col gap-2'>
                <label
                  className='text-[13px] font-medium leading-5 text-black-clear-100-v2'
                  data-testid='cli-agent-cards-label-environment-overrides-json-2'
                >
                  <Trans>Environment overrides (JSON)</Trans>
                </label>
                <Textarea
                  value={envText}
                  onValueChange={setEnvText}
                  minRows={5}
                  placeholder='{}'
                  classNames={CODE_TEXTAREA_CLASS_NAMES}
                />
              </div>
            </AdvancedSettings>
            <Switch
              size='sm'
              color='success'
              isDisabled={saving}
              isSelected={enabled}
              onValueChange={value => void handleEnabledChange(value)}
            />
          </div>
        }
        contentClassName='flex flex-col gap-3 pb-5'
        description={
          <div className='flex items-center gap-1.5'>
            <span>
              <Trans>Claude Code supports models from different providers</Trans>
            </span>
            <Button
              size='sm'
              variant='secondary'
              className='h-5 shrink-0 gap-1 px-2'
              onPress={() => setIsAddModalOpen(true)}
              isDisabled={saving}
            >
              <Trans>Add provider</Trans>
              <PlusAddIcon size={14} />
            </Button>
          </div>
        }
      >
        {activeProviders.length === 0 ? (
          <div className='rounded-[6px] border border-dashed border-black-clear-6-v2 px-3 py-5 text-center text-xs text-black-clear-45-v2'>
            <Trans>No providers configured. Click "Add provider" to get started.</Trans>
          </div>
        ) : (
          activeProviders.map(providerId => (
            <ClaudeCodeProviderGroup
              key={providerId}
              providerId={providerId}
              config={config}
              authStatus={authStatuses[providerId]}
              disabled={!enabled}
              onEnableParent={() => handleEnabledChange(true)}
              onEdit={() => setEditingProviderId(providerId)}
              onRemove={() => void handleRemoveProvider(providerId)}
            />
          ))
        )}
      </ModelsConfigCard>

      <ClaudeCodeAddModelModal
        isOpen={isAddModalOpen || editingProviderId !== null}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingProviderId(null);
        }}
        config={config}
        existingProviders={activeProviders}
        editingProviderId={editingProviderId}
      />
    </>
  );
});

export function ClaudeCodeProviderGroup({
  providerId,
  config,
  authStatus,
  disabled,
  onEnableParent,
  onEdit,
  onRemove,
  onToggleModel,
}: {
  providerId: ClaudeCodeProviderId;
  config: ClaudeCodeCliConfig;
  authStatus?: ClaudeCodeAuthStatus;
  disabled: boolean;
  onEnableParent?: () => void | Promise<unknown>;
  onEdit: () => void;
  onRemove: () => void;
  onToggleModel?: (modelId: string, enabled: boolean) => void;
}) {
  const preset = useMemo(() => getClaudeCodeProviderPreset(providerId), [providerId]);
  const providerConfig = useMemo(
    () => (config.providerConfigs?.[providerId] ?? {}) as ClaudeCodeProviderConfig,
    [config.providerConfigs, providerId],
  );
  const providerModels = useMemo(
    () => getClaudeCodeProviderModelEntries(providerId, config),
    [config, providerId],
  );
  const modelPreferences = config.models ?? {};
  const advancedEnv = useMemo(
    () => buildProviderAdvancedEnvJson(providerId, providerConfig),
    [providerConfig, providerId],
  );

  return (
    <div className='group/provider mt-1 flex flex-col gap-3 rounded-[6px]'>
      <div className='flex min-w-0 flex-wrap items-center gap-3 pl-0.5'>
        <div className='flex min-w-0 items-center gap-1'>
          <span
            aria-hidden='true'
            className='h-[10px] w-0.5 shrink-0 bg-black-clear-35-v2'
          />
          <span className='truncate text-[14px] font-semibold leading-[20px] text-black-clear-85-v2'>
            {preset.label}
          </span>
        </div>
        <div className='invisible flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover/provider:visible group-hover/provider:opacity-[0.65] group-focus-within/provider:visible group-focus-within/provider:opacity-[0.65]'>
          <IconButton size='sm' icon={<EditPencilIcon />} onPress={onEdit} />
          <IconButton size='sm' icon={<TrashIcon />} onPress={onRemove} />
        </div>
      </div>

      {providerModels.length > 0 ? (
        <div className='flex flex-col overflow-hidden rounded-[8px] border-[0.5px] border-black-clear-8-v2'>
          {providerModels.map((modelPreset, index) => {
            const modelId = `${providerId}/${modelPreset.id}`;
            const isEnabled = modelPreferences[modelId] ?? modelPreset.enabledByDefault ?? true;
            const ModelIcon = getModelIcon(modelPreset.icon);

            return (
              <div key={modelPreset.id}>
                {index > 0 && (
                  <div className='mx-5 h-0 border-t-[0.5px] border-black-clear-8-v2' />
                )}
                <div className='group flex items-center gap-2 px-5 py-3'>
                  <ModelIcon className='size-4 shrink-0' />
                  <span className='min-w-0 flex-1 truncate text-sm font-normal leading-[22px] text-black-clear-85-v2'>
                    {modelPreset.label}
                  </span>
                  <Switch
                    size='sm'
                    color='success'
                    isDisabled={isChildModelToggleDisabled(!disabled, isEnabled)}
                    isSelected={isEnabled}
                    onValueChange={value => {
                      void toggleChildModelWithParent({
                        parentEnabled: !disabled,
                        nextEnabled: value,
                        enableParent: () => onEnableParent?.(),
                        toggleChild: nextEnabled => {
                          if (onToggleModel) {
                            onToggleModel(modelId, nextEnabled);
                            return;
                          }
                          return updateClaudeCodeModelPreference(
                            modelId,
                            nextEnabled,
                            config,
                          );
                        },
                      });
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className='rounded-[6px] border border-dashed border-black-clear-6-v2 px-3 py-4 text-center text-xs text-black-clear-45-v2'>
          <Trans>No models available for this provider yet.</Trans>
        </div>
      )}

      {/* <Textarea
        isReadOnly
        value={JSON.stringify(advancedEnv, null, 2)}
        minRows={Math.min(Math.max(Object.keys(advancedEnv).length + 1, 3), 8)}
        classNames={CODE_TEXTAREA_CLASS_NAMES}
      /> */}
    </div>
  );
}

async function updateClaudeCodeModelPreference(
  modelId: string,
  enabled: boolean,
  baseConfig: ClaudeCodeCliConfig,
): Promise<void> {
  const currentCliAgents = appController.settings?.cliAgents ?? {};
  const currentAgent = currentCliAgents.claudeCode;

  await appController.updateSettings({
    cliAgents: {
      claudeCode: {
        models: {
          ...(baseConfig.models ?? {}),
          ...(currentAgent?.models ?? {}),
          [modelId]: enabled,
        },
      },
    },
  });

  // Update local model state
  const modelKey = `claudecode/${modelId}`;
  appController.agentModels = appController.agentModels.map(model =>
    model.key === modelKey ? { ...model, enabled } : model,
  );
  logByoaTelemetry(
    LogEntry.modelsAction,
    enabled ? 'enable_byoa_model' : 'disable_byoa_model',
    'claudeCode',
    modelKey,
  );
}

export const PiCliAgentCard = observer(function PiCliAgentCard() {
  const config = useMemo(
    () =>
      ({
        ...PI_DEFAULT_RPC_CONFIG,
        ...(appController.settings?.cliAgents?.pi ?? {}),
        args: [...(appController.settings?.cliAgents?.pi?.args ?? PI_DEFAULT_RPC_CONFIG.args)],
        env: {
          ...(PI_DEFAULT_RPC_CONFIG.env ?? {}),
          ...(appController.settings?.cliAgents?.pi?.env ?? {}),
        },
        models: {
          ...PI_DEFAULT_RPC_CONFIG.models,
          ...(appController.settings?.cliAgents?.pi?.models ?? {}),
        },
      }) satisfies PiRpcConfig,
    [appController.settings?.cliAgents?.pi],
  );
  const models = useMemo(
    () => getAgentModelsByPrefix(appController.agentModels ?? [], 'pi/'),
    [appController.agentModels],
  );
  const [enabled, setEnabled] = useState(config.enabled);
  const [command, setCommand] = useState(config.command);
  const [argsText, setArgsText] = useState(config.args.join('\n'));
  const [envText, setEnvText] = useState(stringifyEnv(config.env));
  const [saving, setSaving] = useState(false);
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);

  useEffect(() => {
    setEnabled(config.enabled);
    setCommand(config.command);
    setArgsText(config.args.join('\n'));
    setEnvText(stringifyEnv(config.env));
  }, [config]);

  const handleEnabledChange = async (value: boolean) => {
    const previousValue = enabled;
    setEnabled(value);
    setSaving(true);
    try {
      await updateCliAgentEnabled('pi', value, config);
    } catch (error) {
      setEnabled(previousValue);
      toastController.error(
        createCliAgentSettingsError(
          error instanceof Error ? error.message : t`Unable to update PI settings.`,
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    let parsedEnv: Record<string, string> = {};
    try {
      parsedEnv = envText.trim() ? (JSON.parse(envText) as Record<string, string>) : {};
    } catch {
      toastController.error({
        title: t`Invalid CLI agent settings`,
        description: t`Environment overrides must be valid JSON.`,
      });
      return false;
    }

    const nextCommand = command.trim();
    if (!nextCommand) {
      toastController.error({
        title: t`Invalid CLI agent settings`,
        description: t`Command is required.`,
      });
      return false;
    }

    setSaving(true);
    try {
      await appController.updateSettings({
        cliAgents: {
          pi: {
            ...config,
            transport: 'rpc',
            command: nextCommand,
            args: argsText
              .split('\n')
              .map(arg => arg.trim())
              .filter(Boolean),
            env: parsedEnv,
            enabled,
          },
        },
      });
      await appController.refreshAgentModels();
      logByoaTelemetry(LogEntry.modelsAction, 'save_byoa_settings', 'pi', 'pi/default');
      toastController.success({
        title: t`CLI agent settings saved`,
        description: t`PI RPC configuration has been updated.`,
      });
      return true;
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAgent = async () => {
    setSaving(true);
    try {
      await deleteCliAgent('pi');
      toastController.success({
        title: t`PI removed`,
        description: t`PI configuration has been deleted.`,
      });
    } catch (error) {
      toastController.error({
        title: t`Failed to remove PI`,
        description: error instanceof Error ? error.message : t`Unable to delete PI configuration.`,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModelsConfigCard
      title={t`PI`}
      icon='pi'
      actions={
        <IconButton
          size='sm'
          icon={<TrashIcon />}
          tooltip={t`Delete all`}
          className='text-black-clear-65-v2'
          onPress={() => void handleDeleteAgent()}
          isDisabled={saving}
        />
      }
      persistentActions={
        <div className='flex items-center gap-[14px]'>
          <AdvancedSettings
            isOpen={isAdvancedOpen}
            idPrefix='cli-agent-pi-'
            onOpenChange={setIsAdvancedOpen}
            onSave={handleSave}
            isSaving={saving}
          >
            <div className='flex flex-col gap-2'>
              <label
                className='text-[13px] font-medium leading-5 text-black-clear-100-v2'
                data-testid='cli-agent-cards-label-command-3'
              >
                <Trans>Command</Trans>
              </label>
              <Input
                value={command}
                onValueChange={setCommand}
                placeholder='pi'
                classNames={INPUT_CLASS_NAMES}
              />
            </div>
            <div className='flex flex-col gap-2'>
              <label
                className='text-[13px] font-medium leading-5 text-black-clear-100-v2'
                data-testid='cli-agent-cards-label-arguments'
              >
                <Trans>Arguments</Trans>
              </label>
              <Textarea
                value={argsText}
                onValueChange={setArgsText}
                minRows={3}
                placeholder='--mode\nrpc\n--no-session'
                classNames={TEXTAREA_CLASS_NAMES}
              />
            </div>
            <div className='flex flex-col gap-2'>
              <label
                className='text-[13px] font-medium leading-5 text-black-clear-100-v2'
                data-testid='cli-agent-cards-label-environment-overrides-json-3'
              >
                <Trans>Environment overrides (JSON)</Trans>
              </label>
              <Textarea
                value={envText}
                onValueChange={setEnvText}
                minRows={5}
                placeholder='{}'
                classNames={CODE_TEXTAREA_CLASS_NAMES}
              />
            </div>
          </AdvancedSettings>
          <Switch
            size='sm'
            color='success'
            isDisabled={saving}
            isSelected={enabled}
            onValueChange={value => void handleEnabledChange(value)}
          />
        </div>
      }
      contentClassName='flex flex-col gap-3'
    >
      <ModelToggleGrid agentKey='pi' models={models} disabled={!enabled} baseConfig={config} />
    </ModelsConfigCard>
  );
});

export const OpenCodeCliAgentCard = observer(function OpenCodeCliAgentCard() {
  const config = useMemo(
    () =>
      ({
        ...OPENCODE_DEFAULT_CLI_CONFIG,
        ...(appController.settings?.cliAgents?.openCode ?? {}),
        args: [
          ...(appController.settings?.cliAgents?.openCode?.args ??
            OPENCODE_DEFAULT_CLI_CONFIG.args),
        ],
        env: {
          ...(OPENCODE_DEFAULT_CLI_CONFIG.env ?? {}),
          ...(appController.settings?.cliAgents?.openCode?.env ?? {}),
        },
        models: {
          ...OPENCODE_DEFAULT_CLI_CONFIG.models,
          ...(appController.settings?.cliAgents?.openCode?.models ?? {}),
        },
      }) satisfies OpenCodeCliConfig,
    [appController.settings?.cliAgents?.openCode],
  );
  const models = useMemo(
    () => getAgentModelsByPrefix(appController.agentModels ?? [], 'opencode/'),
    [appController.agentModels],
  );
  const [enabled, setEnabled] = useState(config.enabled);
  const [command, setCommand] = useState(config.command);
  const [argsText, setArgsText] = useState(config.args.join('\n'));
  const [envText, setEnvText] = useState(stringifyEnv(config.env));
  const [saving, setSaving] = useState(false);
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);

  useEffect(() => {
    setEnabled(config.enabled);
    setCommand(config.command);
    setArgsText(config.args.join('\n'));
    setEnvText(stringifyEnv(config.env));
  }, [config]);

  const handleEnabledChange = async (value: boolean) => {
    const previousValue = enabled;
    setEnabled(value);
    setSaving(true);
    try {
      await updateCliAgentEnabled('openCode', value, config);
    } catch (error) {
      setEnabled(previousValue);
      toastController.error(
        createCliAgentSettingsError(
          error instanceof Error ? error.message : t`Unable to update OpenCode settings.`,
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    let parsedEnv: Record<string, string> = {};
    try {
      parsedEnv = envText.trim() ? (JSON.parse(envText) as Record<string, string>) : {};
    } catch {
      toastController.error({
        title: t`Invalid CLI agent settings`,
        description: t`Environment overrides must be valid JSON.`,
      });
      return false;
    }

    const nextCommand = command.trim();
    if (!nextCommand) {
      toastController.error({
        title: t`Invalid CLI agent settings`,
        description: t`Command is required.`,
      });
      return false;
    }

    setSaving(true);
    try {
      await appController.updateSettings({
        cliAgents: {
          openCode: {
            ...config,
            transport: 'acp',
            command: nextCommand,
            args: argsText
              .split('\n')
              .map(arg => arg.trim())
              .filter(Boolean),
            env: parsedEnv,
            enabled,
          },
        },
      });
      await appController.refreshAgentModels();
      logByoaTelemetry(LogEntry.modelsAction, 'save_byoa_settings', 'openCode', 'opencode/default');
      toastController.success({
        title: t`CLI agent settings saved`,
        description: t`OpenCode configuration has been updated.`,
      });
      return true;
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAgent = async () => {
    setSaving(true);
    try {
      await deleteCliAgent('openCode');
      toastController.success({
        title: t`OpenCode removed`,
        description: t`OpenCode configuration has been deleted.`,
      });
    } catch (error) {
      toastController.error({
        title: t`Failed to remove OpenCode`,
        description:
          error instanceof Error ? error.message : t`Unable to delete OpenCode configuration.`,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModelsConfigCard
      title={t`OpenCode`}
      icon='opencode'
      actions={
        <IconButton
          size='sm'
          icon={<TrashIcon />}
          tooltip={t`Delete all`}
          className='text-black-clear-65-v2'
          onPress={() => void handleDeleteAgent()}
          isDisabled={saving}
        />
      }
      persistentActions={
        <div className='flex items-center gap-[14px]'>
          <AdvancedSettings
            isOpen={isAdvancedOpen}
            idPrefix='cli-agent-openCode-'
            onOpenChange={setIsAdvancedOpen}
            onSave={handleSave}
            isSaving={saving}
          >
            <div className='flex flex-col gap-2'>
              <label
                className='text-[13px] font-medium leading-5 text-black-clear-100-v2'
                data-testid='cli-agent-cards-label-command-4'
              >
                <Trans>Command</Trans>
              </label>
              <Input
                value={command}
                onValueChange={setCommand}
                placeholder='opencode'
                classNames={INPUT_CLASS_NAMES}
              />
            </div>
            <div className='flex flex-col gap-2'>
              <label
                className='text-[13px] font-medium leading-5 text-black-clear-100-v2'
                data-testid='cli-agent-cards-label-arguments-2'
              >
                <Trans>Arguments</Trans>
              </label>
              <Textarea
                value={argsText}
                onValueChange={setArgsText}
                minRows={3}
                placeholder='acp'
                classNames={TEXTAREA_CLASS_NAMES}
              />
            </div>
            <div className='flex flex-col gap-2'>
              <label
                className='text-[13px] font-medium leading-5 text-black-clear-100-v2'
                data-testid='cli-agent-cards-label-environment-overrides-json-4'
              >
                <Trans>Environment overrides (JSON)</Trans>
              </label>
              <Textarea
                value={envText}
                onValueChange={setEnvText}
                minRows={5}
                placeholder='{}'
                classNames={CODE_TEXTAREA_CLASS_NAMES}
              />
            </div>
          </AdvancedSettings>
          <Switch
            size='sm'
            color='success'
            isDisabled={saving}
            isSelected={enabled}
            onValueChange={value => void handleEnabledChange(value)}
          />
        </div>
      }
      contentClassName='flex flex-col gap-3'
    >
      <ModelToggleGrid
        agentKey='openCode'
        models={models}
        disabled={!enabled}
        baseConfig={config}
      />
    </ModelsConfigCard>
  );
});

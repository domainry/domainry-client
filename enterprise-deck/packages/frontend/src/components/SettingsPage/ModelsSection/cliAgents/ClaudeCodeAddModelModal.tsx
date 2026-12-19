import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import {
  buildProviderAdvancedEnvJson,
  CLAUDE_CODE_VISIBLE_PROVIDER_IDS,
  getClaudeCodeProviderModelEntries,
  getClaudeCodeProviderPreset,
  parseAdvancedEnvJsonToProviderConfig,
} from '@verdent/core/services/Configuration/claudeCodeConfig';
import { ArrowDownAIcon, ArrowRightIcon, JumpIcon } from '@verdent/design/icons';
import { Button, Input, Modal, Select, SelectItem, Textarea } from '@verdent/design/v2';
import type {
  ClaudeCodeAuthMode,
  ClaudeCodeCliConfig,
  ClaudeCodeConnectionTestInput,
  ClaudeCodeProviderId,
} from '@verdent/main/types';
import { useEffect, useMemo, useState } from 'react';
import { toastController } from '@/components/Toast';
import { appController } from '@/models/AppController';
import { ipcService } from '@/services/IPCService';
import { LogEntry } from '@/services/LogEntry';
import { logByoaTelemetry } from './shared';

interface ClaudeCodeAddModelModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ClaudeCodeCliConfig;
  existingProviders: ClaudeCodeProviderId[];
  editingProviderId?: ClaudeCodeProviderId | null;
}

function stringifyJson(value: Record<string, string>): string {
  return JSON.stringify(value, null, 2);
}

function parseRecordStringJson(text: string): Record<string, string> | null {
  const parsed = text.trim() ? JSON.parse(text) : {};
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const entries = Object.entries(parsed);
  if (entries.some(([, value]) => typeof value !== 'string')) {
    return null;
  }

  return Object.fromEntries(entries) as Record<string, string>;
}

function parseModelNames(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[\n,]/)
        .map(item => item.trim())
        .filter(Boolean),
    ),
  ];
}

export function ClaudeCodeAddModelModal({
  isOpen,
  onClose,
  config,
  existingProviders,
  editingProviderId = null,
}: ClaudeCodeAddModelModalProps) {
  const [providerId, setProviderId] = useState<ClaudeCodeProviderId | ''>('');
  const [authMode, setAuthMode] = useState<ClaudeCodeAuthMode>('api-key');
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [modelNamesText, setModelNamesText] = useState('');
  const [advancedEnvText, setAdvancedEnvText] = useState('{}');
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [testing, setTesting] = useState(false);

  const providerPreset = useMemo(
    () => (providerId ? getClaudeCodeProviderPreset(providerId) : null),
    [providerId],
  );
  const isEditing = editingProviderId !== null;

  const availableProviders = useMemo(
    () =>
      CLAUDE_CODE_VISIBLE_PROVIDER_IDS.filter(
        candidateId =>
          candidateId === editingProviderId || !existingProviders.includes(candidateId),
      ).map(candidateId => getClaudeCodeProviderPreset(candidateId)),
    [editingProviderId, existingProviders],
  );

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (editingProviderId) {
      const preset = getClaudeCodeProviderPreset(editingProviderId);
      const existingConfig = config.providerConfigs?.[editingProviderId];
      setProviderId(editingProviderId);
      setAuthMode(existingConfig?.authMode ?? preset.supportedAuthModes?.[0] ?? preset.authMode);
      setApiKey('');
      setBaseUrl(existingConfig?.baseUrl ?? preset.defaultBaseUrl ?? '');
      setModelNamesText((existingConfig?.modelNames ?? preset.defaultModels ?? []).join(', '));
      setAdvancedEnvText(
        stringifyJson(buildProviderAdvancedEnvJson(editingProviderId, existingConfig)),
      );
    } else {
      setProviderId('');
      setAuthMode('api-key');
      setApiKey('');
      setBaseUrl('');
      setModelNamesText('');
      setAdvancedEnvText('{}');
    }
    setIsAdvancedOpen(false);
  }, [config.providerConfigs, editingProviderId, isOpen]);

  useEffect(() => {
    if (!providerPreset || isEditing) {
      return;
    }

    setAuthMode(providerPreset.supportedAuthModes?.[0] ?? providerPreset.authMode);
    setApiKey('');
    setBaseUrl(providerPreset.defaultBaseUrl ?? '');
    setModelNamesText((providerPreset.defaultModels ?? []).join(', '));
    setAdvancedEnvText(stringifyJson(buildProviderAdvancedEnvJson(providerPreset.id)));
  }, [isEditing, providerPreset]);

  const handleResetAdvancedEnv = () => {
    if (!providerPreset) {
      return;
    }

    setAdvancedEnvText(stringifyJson(buildProviderAdvancedEnvJson(providerPreset.id)));
  };

  const buildDraftConnectionInput = (): ClaudeCodeConnectionTestInput | null => {
    if (!providerId || !providerPreset) {
      return null;
    }

    let parsedEnvJson: Record<string, string>;
    try {
      const parsed = parseRecordStringJson(advancedEnvText);
      if (!parsed) {
        throw new Error('invalid env json');
      }
      parsedEnvJson = parsed;
    } catch {
      toastController.error({
        title: t`Invalid configuration`,
        description: t`Extra Environment Variables must be a JSON object with string values.`,
      });
      return null;
    }

    const modelNames = parseModelNames(modelNamesText);
    if (providerPreset.requiresModelNames && modelNames.length === 0) {
      toastController.error({
        title: t`Invalid configuration`,
        description: t`At least one model name is required for this provider.`,
      });
      return null;
    }

    const trimmedBaseUrl = baseUrl.trim();
    if (
      providerPreset.fields.includes('baseUrl') &&
      !trimmedBaseUrl &&
      !providerPreset.defaultBaseUrl
    ) {
      toastController.error({
        title: t`Invalid configuration`,
        description: t`Base URL is required for this provider.`,
      });
      return null;
    }

    const trimmedApiKey = apiKey.trim();
    const parsedProviderConfig = parseAdvancedEnvJsonToProviderConfig(parsedEnvJson);

    return {
      transport: config.transport,
      command: config.command,
      args: config.args,
      env: config.env,
      provider: providerId,
      providerConfigs: {
        ...(config.providerConfigs ?? {}),
        [providerId]: {
          ...parsedProviderConfig,
          authMode,
          baseUrl:
            providerPreset.fields.includes('baseUrl') && trimmedBaseUrl
              ? trimmedBaseUrl
              : undefined,
          modelNames: modelNames.length > 0 ? modelNames : undefined,
        },
      },
      enabled: config.enabled,
      models: config.models,
      apiKey: providerPreset.fields.includes('apiKey') && trimmedApiKey ? trimmedApiKey : undefined,
    };
  };

  const handleTestConnection = async () => {
    if (!providerId || !providerPreset) {
      return;
    }

    const connectionInput = buildDraftConnectionInput();
    if (!connectionInput) {
      return;
    }

    setTesting(true);
    try {
      const result = await ipcService.appConfig.testClaudeCodeConnection(connectionInput);
      if (!result.success) {
        throw new Error(result.error ?? 'Failed to connect to provider');
      }

      toastController.success({
        title: t`Connection successful`,
        description: t`${providerPreset.label} is reachable with the current configuration.`,
      });
    } catch (error) {
      toastController.error({
        title: t`Connection failed`,
        description:
          error instanceof Error
            ? error.message
            : t`Unable to verify the current provider configuration.`,
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = async () => {
    if (!providerId || !providerPreset) {
      return;
    }

    const connectionInput = buildDraftConnectionInput();
    if (!connectionInput) {
      return;
    }

    const trimmedApiKey = connectionInput.apiKey;
    const nextProviderConfigs = connectionInput.providerConfigs ?? {};

    setSubmitting(true);
    try {
      const nextActiveProviders = isEditing
        ? [...(config.activeProviders ?? [])]
        : [...(config.activeProviders ?? []), providerId];
      const nextClaudeCodeConfig = {
        ...config,
        activeProviders: nextActiveProviders,
        provider:
          config.provider && nextActiveProviders.includes(config.provider)
            ? config.provider
            : nextActiveProviders[0],
        providerConfigs: nextProviderConfigs,
      } satisfies ClaudeCodeCliConfig;
      const nextModels = {
        ...(config.models ?? {}),
      };
      const providerModelEntries = getClaudeCodeProviderModelEntries(
        providerId,
        nextClaudeCodeConfig,
      );
      for (const modelEntry of providerModelEntries) {
        if (modelEntry.enabledByDefault) {
          nextModels[`${providerId}/${modelEntry.id}`] = true;
        }
      }
      const savedConfig = { ...nextClaudeCodeConfig, models: nextModels };

      if (providerPreset.fields.includes('apiKey') && trimmedApiKey) {
        await ipcService.claudeCode.saveApiKey(providerId, trimmedApiKey);
      }
      await appController.updateSettings({
        cliAgents: {
          claudeCode: {
            activeProviders: savedConfig.activeProviders,
            provider: savedConfig.provider,
            providerConfigs: savedConfig.providerConfigs,
            models: savedConfig.models,
          },
        },
      });
      await appController.refreshAgentModels();
      logByoaTelemetry(
        isEditing ? LogEntry.modelsAction : LogEntry.models,
        isEditing ? 'save_byoa_provider' : 'add_byoa_provider',
        'claudeCode',
        `claudecode/${providerId}/default`,
      );

      toastController.success({
        title: isEditing ? t`Provider updated` : t`Provider added`,
        description: isEditing
          ? t`${providerPreset.label} configuration has been updated.`
          : t`${providerPreset.label} has been configured for Claude Code.`,
      });
      onClose();
    } catch (error) {
      toastController.error({
        title: isEditing ? t`Failed to update provider` : t`Failed to add provider`,
        description:
          error instanceof Error
            ? error.message
            : isEditing
              ? t`Unable to update provider configuration.`
              : t`Unable to save provider configuration.`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const supportsAuthModeSwitch = (providerPreset?.supportedAuthModes?.length ?? 0) > 1;
  const showsApiKeyInput = !!providerPreset?.fields.includes('apiKey');
  const showsBaseUrlInput = !!providerPreset?.fields.includes('baseUrl');
  const showsModelNamesInput = !!providerPreset?.fields.includes('modelNames');
  const isValid =
    !!providerId &&
    (!providerPreset?.requiresModelNames || parseModelNames(modelNamesText).length > 0) &&
    (!showsBaseUrlInput || !!baseUrl.trim() || !!providerPreset?.defaultBaseUrl);

  const apiKeyLabel =
    providerPreset && supportsAuthModeSwitch
      ? authMode === 'auth-token'
        ? t`Auth token`
        : t`API key`
      : providerPreset?.apiKeyLabel;

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={open => !open && onClose()}
      header={t`Claude Code`}
      showCloseButton
      className='max-w-[560px] rounded-[12px]'
      classNames={{ backdrop: 'bg-black/50' }}
      footerContent={
        <div className='flex w-full items-center justify-end gap-2'>
          <Button variant='outline' onPress={onClose} isDisabled={submitting || testing}>
            <Trans>Cancel</Trans>
          </Button>
          <Button
            variant='outline'
            onPress={() => void handleTestConnection()}
            isDisabled={!isValid || submitting || testing}
            isLoading={testing}
          >
            <Trans>Test connection</Trans>
          </Button>
          <Button
            variant='brand'
            onPress={() => void handleSubmit()}
            isDisabled={!isValid || submitting || testing}
            isLoading={submitting}
          >
            {isEditing ? <Trans>Save changes</Trans> : <Trans>Add provider</Trans>}
          </Button>
        </div>
      }
    >
      <div className='mt-1 flex flex-col gap-4'>
        <p className='text-[12px] leading-[18px] text-black-clear-45-v2'>
          <Trans>
            Select a preset, fill the provider-specific fields, then review any extra env JSON.
          </Trans>
        </p>

        <div className='flex flex-col gap-2'>
          <label className='text-[13px] font-medium leading-5 text-black-clear-100-v2' data-testid='claude-code-add-model-modal-label-provider-preset'>
            <Trans>Provider preset</Trans>
          </label>
          <Select
            placeholder={t`Select provider`}
            selectedKeys={providerId ? [providerId] : []}
            onSelectionChange={keys => {
              const selected = Array.from(keys)[0] as ClaudeCodeProviderId | undefined;
              if (selected) {
                setProviderId(selected);
              }
            }}
            isDisabled={isEditing}
          >
            {availableProviders.map(preset => (
              <SelectItem
                key={preset.id}
                textValue={preset.label}
              >
                {preset.label}
              </SelectItem>
            ))}
          </Select>
        </div>

        {providerPreset ? (
          <>
            <div className='flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] leading-[18px] text-black-clear-45-v2'>
              {providerPreset.description ? <span>{providerPreset.description}</span> : null}
              {providerPreset.getApiKeyUrl ? (
                <button
                  type='button'
                  className='inline-flex items-center gap-1 text-black-clear-65-v2 hover:text-black-clear-85-v2'
                  onClick={() => ipcService.file.openExternal(providerPreset.getApiKeyUrl!)}
                 data-testid='claude-code-add-model-modal-button-get-api-key'>
                  <JumpIcon className='h-3 w-3' />
                  <Trans>Get API key</Trans>
                </button>
              ) : null}
              {providerPreset.docsUrl ? (
                <button
                  type='button'
                  className='inline-flex items-center gap-1 text-black-clear-65-v2 hover:text-black-clear-85-v2'
                  onClick={() => ipcService.file.openExternal(providerPreset.docsUrl!)}
                 data-testid='claude-code-add-model-modal-button-documentation'>
                  <JumpIcon className='h-3 w-3' />
                  <Trans>Documentation</Trans>
                </button>
              ) : null}
            </div>

            {supportsAuthModeSwitch ? (
              <div className='flex flex-col gap-2'>
                <label className='text-[13px] font-medium leading-5 text-black-clear-100-v2' data-testid='claude-code-add-model-modal-label-authentication'>
                  <Trans>Authentication</Trans>
                </label>
                <Select
                  selectedKeys={[authMode]}
                  onSelectionChange={keys => {
                    const selected = Array.from(keys)[0] as ClaudeCodeAuthMode | undefined;
                    if (selected) {
                      setAuthMode(selected);
                    }
                  }}
                >
                  <SelectItem
                    key='api-key'
                    textValue={t`API key`}
                  >
                    <Trans>API key</Trans>
                  </SelectItem>
                  <SelectItem
                    key='auth-token'
                    textValue={t`Auth token`}
                  >
                    <Trans>Auth token</Trans>
                  </SelectItem>
                </Select>
              </div>
            ) : null}

            {showsApiKeyInput ? (
              <div className='flex flex-col gap-2'>
                <label className='text-[13px] font-medium leading-5 text-black-clear-100-v2' data-testid='claude-code-add-model-modal-label'>
                  {apiKeyLabel}
                </label>
                <Input
                  type='password'
                  value={apiKey}
                  onValueChange={setApiKey}
                  placeholder={authMode === 'auth-token' ? 'token-...' : 'sk-...'}
                />
                <p className='text-[11px] leading-[16px] text-black-clear-45-v2'>
                  <Trans>
                    Leave this blank to keep using matching Claude Code environment variables if
                    they are already set.
                  </Trans>
                </p>
              </div>
            ) : null}

            {showsBaseUrlInput ? (
              <div className='flex flex-col gap-2'>
                <label className='text-[13px] font-medium leading-5 text-black-clear-100-v2' data-testid='claude-code-add-model-modal-label-base-url'>
                  <Trans>Base URL</Trans>
                </label>
                <Input
                  value={baseUrl}
                  onValueChange={setBaseUrl}
                  placeholder={providerPreset.defaultBaseUrl ?? 'https://api.example.com'}
                />
              </div>
            ) : null}

            {showsModelNamesInput ? (
              <div className='flex flex-col gap-2'>
                <label className='text-[13px] font-medium leading-5 text-black-clear-100-v2' data-testid='claude-code-add-model-modal-label-model-name'>
                  <Trans>Model name</Trans>
                </label>
                <Input
                  value={modelNamesText}
                  onValueChange={setModelNamesText}
                  placeholder='model-name'
                />
                <p className='text-[11px] leading-[16px] text-black-clear-45-v2'>
                  <Trans>Enter the provider model name. Use commas to add more than one.</Trans>
                </p>
              </div>
            ) : null}

            <div className='flex flex-col gap-3'>
              <button
                type='button'
                className='flex w-full items-center gap-2 text-left text-[12px] font-medium leading-[18px] text-black-clear-65-v2 hover:text-black-clear-85-v2'
                onClick={() => setIsAdvancedOpen(v => !v)}
               data-testid='claude-code-add-model-modal-button-advanced-options'>
                {isAdvancedOpen ? (
                  <ArrowDownAIcon className='h-4 w-4' />
                ) : (
                  <ArrowRightIcon className='h-4 w-4' />
                )}
                <span>
                  <Trans>Advanced options</Trans>
                </span>
              </button>
              {isAdvancedOpen ? (
                <div className='flex flex-col gap-3 rounded-[6px] border border-black-clear-6-v2 p-3'>
                  <div className='flex items-center justify-between gap-3'>
                    <label className='text-[13px] font-medium leading-5 text-black-clear-100-v2' data-testid='claude-code-add-model-modal-label-extra-environment-variables-js'>
                      <Trans>Extra environment variables (JSON)</Trans>
                    </label>
                    <Button
                      size='xs'
                      variant='outline'
                      className='h-7'
                      onPress={handleResetAdvancedEnv}
                    >
                      <Trans>Reset to preset</Trans>
                    </Button>
                  </div>
                  <Textarea
                    value={advancedEnvText}
                    onValueChange={setAdvancedEnvText}
                    minRows={10}
                    placeholder='{}'
                    classNames={{ input: 'font-mono' }}
                  />
                  <p className='text-[11px] leading-[16px] text-black-clear-45-v2'>
                    {showsModelNamesInput ? (
                      <Trans>
                        Only extra provider env keys belong here. Authentication, Base URL, and
                        model names stay in the main form.
                      </Trans>
                    ) : (
                      <Trans>
                        Only extra provider env keys belong here. Authentication and Base URL stay
                        in the main form.
                      </Trans>
                    )}
                  </p>
                </div>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
    </Modal>
  );
}

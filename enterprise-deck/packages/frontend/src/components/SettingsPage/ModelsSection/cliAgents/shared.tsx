import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { SetUpFloatIcon } from '@verdent/design/icons';
import { Button, IconButton, Modal, Switch, Tooltip } from '@verdent/design/v2';
import type {
  AgentModel,
  ClaudeCodeCliConfig,
  CliAgentsConfigPatch,
  CodexCliConfig,
  OpenCodeCliConfig,
  PiRpcConfig,
} from '@verdent/main/types';
import { toJS } from 'mobx';
import type { ReactNode } from 'react';

import { appController } from '@/models/AppController';
import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';
import { getModelIcon } from '@/utils/modelIconMapping';
import { buildModelSet } from '@/utils/telemetryUtils';
import {
  isChildModelToggleDisabled,
  toggleChildModelWithParent,
} from '../parentChildModelToggle';

export type CliAgentSettingsKey = 'codex' | 'claudeCode' | 'pi' | 'openCode';
export type CliAgentBaseConfig =
  | CodexCliConfig
  | ClaudeCodeCliConfig
  | PiRpcConfig
  | OpenCodeCliConfig;

export function stringifyEnv(env: Record<string, string> | undefined): string {
  return JSON.stringify(env ?? {}, null, 2);
}

export function getAgentModelsByPrefix(agentModels: AgentModel[], prefix: string): AgentModel[] {
  return agentModels.filter(model => model.key.startsWith(prefix));
}

export function getModelIdFromKey(modelKey: string): string {
  return modelKey.replace(/^(codex|claudecode|acp|pi|opencode)\//, '');
}

function getCliAgentTelemetryLabel(agentKey: CliAgentSettingsKey): string {
  switch (agentKey) {
    case 'claudeCode':
      return 'claudecode';
    case 'openCode':
      return 'opencode';
    default:
      return agentKey;
  }
}

function buildCliAgentTelemetryMessage(modelKey: string) {
  return {
    content: [],
    mode: 'normal' as const,
    agentModel: modelKey,
    planModel: modelKey,
    thinkLevel: 0,
  };
}

export function logByoaTelemetry(
  entry: LogEntry.models | LogEntry.modelsAction,
  target: string,
  agentKey: CliAgentSettingsKey,
  modelKey?: string,
): void {
  const effectiveModelKey = modelKey ?? `${getCliAgentTelemetryLabel(agentKey)}/default`;
  const modelSet = buildModelSet(buildCliAgentTelemetryMessage(effectiveModelKey));
  const enableAutoValue = appController.settings?.managerModels?.workerMode === 'manual' ? 0 : 1;
  telemetryService.log(entry, {
    page: 'models',
    type: 'click',
    target,
    ext: {
      byoa_supplier: getCliAgentTelemetryLabel(agentKey),
      model_set: modelSet
        ? {
            ...modelSet,
            enable_auto: enableAutoValue,
          }
        : undefined,
    },
  });
}

export function updateLocalAgentModelEnabled(modelKey: string, enabled: boolean): void {
  appController.agentModels = appController.agentModels.map(model =>
    model.key === modelKey ? { ...model, enabled } : model,
  );
}

export async function updateCliAgentModelPreference(
  agentKey: CliAgentSettingsKey,
  modelId: string,
  enabled: boolean,
  baseConfig: CliAgentBaseConfig,
): Promise<void> {
  const currentCliAgents = toJS(appController.settings?.cliAgents ?? {});
  const currentAgent = currentCliAgents[agentKey];
  const modelKey = `${agentKey === 'claudeCode' ? 'claudecode' : agentKey === 'openCode' ? 'opencode' : agentKey}/${modelId}`;

  await appController.updateSettings({
    cliAgents: {
      [agentKey]: {
        ...baseConfig,
        ...currentAgent,
        models: {
          ...(baseConfig.models ?? {}),
          ...(currentAgent?.models ?? {}),
          [modelId]: enabled,
        },
      },
    },
  });
  updateLocalAgentModelEnabled(modelKey, enabled);
  logByoaTelemetry(
    LogEntry.modelsAction,
    enabled ? 'enable_byoa_model' : 'disable_byoa_model',
    agentKey,
    modelKey,
  );
}

export async function updateCliAgentEnabled(
  agentKey: CliAgentSettingsKey,
  enabled: boolean,
  baseConfig: CliAgentBaseConfig,
): Promise<void> {
  const currentCliAgents = toJS(appController.settings?.cliAgents ?? {});
  const currentAgent = currentCliAgents[agentKey];

  await appController.updateSettings({
    cliAgents: {
      [agentKey]: {
        ...baseConfig,
        ...currentAgent,
        enabled,
      },
    },
  });

  await appController.refreshAgentModels();
  logByoaTelemetry(
    LogEntry.modelsAction,
    enabled ? 'enable_byoa_agent' : 'disable_byoa_agent',
    agentKey,
  );
}

export async function deleteCliAgent(agentKey: CliAgentSettingsKey): Promise<void> {
  const cliAgents: CliAgentsConfigPatch = { [agentKey]: null };
  await appController.updateSettings({ cliAgents });
  await appController.refreshAgentModels();
}

export function ModelToggleGrid({
  agentKey,
  models,
  disabled,
  baseConfig,
}: {
  agentKey: CliAgentSettingsKey;
  models: AgentModel[];
  disabled: boolean;
  baseConfig: CliAgentBaseConfig;
}) {
  const modelPreferences = appController.settings?.cliAgents?.[agentKey]?.models ?? {};

  if (models.length === 0) {
    return (
      <div className='rounded-[6px] border border-dashed border-black-clear-6-v2 px-3 py-5 text-center text-xs text-black-clear-45-v2'>
        <Trans>No models available.</Trans>
      </div>
    );
  }

  return (
    <div className='-mx-5 flex flex-col'>
      {models.map((model, index) => {
        const modelId = getModelIdFromKey(model.key);
        const enabled = modelPreferences[modelId] ?? model.enabled ?? true;
        const ModelIcon = getModelIcon(model.icon);
        const label = model.label
          .replace(/^Codex \/ /, '')
          .replace(/^PI \/ /, '')
          .replace(/^ClaudeCode \/ /, '')
          .replace(/^ACP \/ /, '')
          .replace(/^OpenCode \/ /, '');

        return (
          <div key={model.key}>
            {index > 0 && (
              <div className='mx-5 h-0 border-t-[0.5px] border-black-clear-8-v2' />
            )}
            <div className='group flex items-center gap-2 px-5 py-3'>
              <ModelIcon className='size-4 shrink-0' />
              <span className='min-w-0 flex-1 truncate text-sm font-normal leading-[22px] text-black-clear-85-v2'>
                {label}
              </span>
              <Switch
                size='sm'
                color='success'
                isDisabled={isChildModelToggleDisabled(!disabled, enabled)}
                isSelected={enabled}
                onValueChange={value => {
                  void toggleChildModelWithParent({
                    parentEnabled: !disabled,
                    nextEnabled: value,
                    enableParent: () => updateCliAgentEnabled(agentKey, true, baseConfig),
                    toggleChild: nextEnabled =>
                      updateCliAgentModelPreference(
                        agentKey,
                        modelId,
                        nextEnabled,
                        baseConfig,
                      ),
                  });
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export const INPUT_CLASS_NAMES = {
  base: 'w-full',
  inputWrapper: 'h-8 min-h-8 rounded-[4px] px-2 py-1 shadow-none',
  input:
    'font-normal text-[13px] leading-5 text-black-clear-85-v2 placeholder:text-black-clear-25-v2',
} as const;

export const TEXTAREA_CLASS_NAMES = {
  base: 'w-full',
  inputWrapper: 'rounded-[4px] px-2 py-1.5 shadow-none',
  input:
    'font-normal text-[13px] leading-5 text-black-clear-85-v2 placeholder:text-black-clear-25-v2',
} as const;

export const CODE_TEXTAREA_CLASS_NAMES = {
  ...TEXTAREA_CLASS_NAMES,
  input:
    'font-mono text-[12px] leading-5 text-black-clear-85-v2 placeholder:text-black-clear-25-v2',
} as const;

export function AdvancedSettings({
  isOpen,
  onOpenChange,
  onSave,
  isSaving = false,
  children,
  idPrefix = '',
}: {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onSave: () => boolean | Promise<boolean>;
  isSaving?: boolean;
  children: ReactNode;
  idPrefix?: string;
}) {
  return (
    <>
      <Tooltip content={t`Advanced settings`}>
        <IconButton
          size='sm'
          aria-label={t`Advanced settings`}
          icon={<SetUpFloatIcon className='size-4' />}
          className='text-black-clear-65-v2'
          onPress={() => onOpenChange(true)}
          data-testid={`${idPrefix}shared-button-advanced-settings`}
        />
      </Tooltip>
      <Modal
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        header={t`Advanced settings`}
        showCloseButton
        footerContent={
          <div className='flex w-full items-center justify-end gap-2'>
            <Button
              size='sm'
              variant='outline'
              className='h-8'
              onPress={() => onOpenChange(false)}
              isDisabled={isSaving}
            >
              <Trans>Cancel</Trans>
            </Button>
            <Button
              size='sm'
              variant='brand'
              className='h-8'
              onPress={() => {
                void Promise.resolve(onSave()).then(saved => {
                  if (saved) onOpenChange(false);
                });
              }}
              isLoading={isSaving}
              data-testid={`${idPrefix}shared-button-save-advanced-settings`}
            >
              <Trans>Save</Trans>
            </Button>
          </div>
        }
        className='max-w-[560px] rounded-[12px] border border-black-clear-6-v2 bg-background-deck-overlay-modal-v2 shadow-[0px_4px_5px_rgba(0,0,0,0.1)] backdrop-blur-[15px]'
        classNames={{ backdrop: 'bg-black/50' }}
      >
        <div className='mt-1 flex flex-col gap-3'>{children}</div>
      </Modal>
    </>
  );
}

export function createCliAgentSettingsError(message?: string) {
  return {
    title: t`CLI agent settings update failed`,
    description: message,
  };
}

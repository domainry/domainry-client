import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { DEFAULT_CLAUDE_CODE_CONFIG } from '@verdent/core/services/Configuration/claudeCodeConfig';
import { CODEX_DEFAULT_CLI_CONFIG } from '@verdent/core/services/Configuration/codexConfig';
import { OPENCODE_DEFAULT_CLI_CONFIG } from '@verdent/core/services/Configuration/openCodeConfig';
import { PI_DEFAULT_RPC_CONFIG } from '@verdent/core/services/Configuration/piConfig';
import { Spinner } from '@verdent/design';
import { Checkbox, Modal } from '@verdent/design/v2';
import type {
  AgentModelIcon,
  AvailableCliAgent,
  ClaudeCodeCliConfig,
  CliAgentId,
  CliAgentsConfigPatch,
  CodexCliConfig,
  OpenCodeCliConfig,
  PiRpcConfig,
} from '@verdent/main/types';
import { observer } from 'mobx-react-lite';
import type { KeyboardEvent } from 'react';
import { useEffect, useState } from 'react';
import { appController } from '@/models/AppController';
import { ipcService } from '@/services/IPCService';
import { LogEntry } from '@/services/LogEntry';
import { getModelIcon } from '@/utils/modelIconMapping';
import { logByoaTelemetry } from './cliAgents/shared';

interface DetectedAgent {
  id: CliAgentId;
  label: string;
  icon: AgentModelIcon;
}

const DEFAULT_CONFIGS: Record<
  CliAgentId,
  CodexCliConfig | ClaudeCodeCliConfig | PiRpcConfig | OpenCodeCliConfig
> = {
  codex: CODEX_DEFAULT_CLI_CONFIG,
  claudeCode: DEFAULT_CLAUDE_CODE_CONFIG,
  pi: PI_DEFAULT_RPC_CONFIG,
  openCode: OPENCODE_DEFAULT_CLI_CONFIG,
};

function buildDetectedAgents(available: AvailableCliAgent[]): DetectedAgent[] {
  return available.map(a => ({ id: a.id, label: a.label, icon: a.icon }));
}

interface CliAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAgentAdded: () => void;
}

export const CliAgentModal = observer(({ isOpen, onClose, onAgentAdded }: CliAgentModalProps) => {
  useLingui();
  const [isScanning, setIsScanning] = useState(false);
  const [detectedAgents, setDetectedAgents] = useState<DetectedAgent[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<CliAgentId>>(new Set());
  const [initialIds, setInitialIds] = useState<Set<CliAgentId>>(new Set());
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setIsScanning(true);
    setDetectedAgents([]);
    setSelectedIds(new Set());
    setInitialIds(new Set());
    void ipcService.appConfig
      .scanCliAgents()
      .then(agents => {
        setDetectedAgents(buildDetectedAgents(agents));
        const configured = appController.settings?.cliAgents ?? {};
        const configuredIds = new Set(
          (agents as AvailableCliAgent[]).filter(a => configured[a.id] != null).map(a => a.id),
        );
        setSelectedIds(configuredIds);
        setInitialIds(configuredIds);
      })
      .finally(() => {
        setIsScanning(false);
      });
  }, [isOpen]);

  const handleToggle = (id: CliAgentId) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleRowKeyDown = (event: KeyboardEvent<HTMLDivElement>, id: CliAgentId) => {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }

    event.preventDefault();
    handleToggle(id);
  };

  const hasChanges = (() => {
    if (selectedIds.size !== initialIds.size) return true;
    for (const id of selectedIds) {
      if (!initialIds.has(id)) return true;
    }
    return false;
  })();

  const handleSave = async () => {
    if (!hasChanges) return;
    setIsSaving(true);
    try {
      const cliAgents: Record<CliAgentId, unknown> = {} as Record<CliAgentId, unknown>;
      for (const agent of detectedAgents) {
        if (selectedIds.has(agent.id) && !initialIds.has(agent.id)) {
          cliAgents[agent.id] = { ...DEFAULT_CONFIGS[agent.id], enabled: true };
        } else if (!selectedIds.has(agent.id) && initialIds.has(agent.id)) {
          cliAgents[agent.id] = null;
        }
      }
      // null values signal deletion to updateConfig
      await appController.updateSettings({ cliAgents: cliAgents as CliAgentsConfigPatch });
      appController.refreshAgentModelsForSelector();
      for (const agent of detectedAgents) {
        if (selectedIds.has(agent.id) && !initialIds.has(agent.id)) {
          logByoaTelemetry(LogEntry.models, 'add_byoa_agent', agent.id);
        }
        if (!selectedIds.has(agent.id) && initialIds.has(agent.id)) {
          logByoaTelemetry(LogEntry.modelsAction, 'remove_byoa_agent', agent.id);
        }
      }
      onAgentAdded();
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={open => !open && onClose()}
      header={t`Add CLI agent`}
      confirmText={t`Save`}
      cancelText={t`Cancel`}
      onConfirm={() => void handleSave()}
      onCancel={onClose}
      showCloseButton
      className='w-[400px] max-w-[calc(100vw-24px)] rounded-[12px]'
      cancelButtonProps={{ variant: 'outline' }}
      confirmButtonProps={{
        variant: 'brand',
        isDisabled: isScanning || isSaving || !hasChanges,
      }}
    >
      <div className='flex flex-col gap-4 pt-5'>
        <p className='text-[12px] leading-[18px] text-black-clear-45-v2'>
          <Trans>Search for agent CLI products on your computer</Trans>
        </p>

        <div className='flex flex-col gap-2'>
          {isScanning ? (
            <div className='flex flex-col items-center gap-2 rounded-[6px] bg-black-clear-4-v2 px-4 py-5'>
              <Spinner size='sm' color='current' />
              <span className='text-[13px] leading-5 text-black-clear-45-v2'>
                <Trans>Searching for CLI agents</Trans>
              </span>
            </div>
          ) : detectedAgents.length > 0 ? (
            <>
              <span className='text-[12px] leading-[18px] text-black-clear-45-v2'>
                <Trans>Found {detectedAgents.length} CLI agents</Trans>
              </span>
              <div className='flex flex-col gap-1'>
                {detectedAgents.map(agent => {
                  const Icon = getModelIcon(agent.icon);
                  const checked = selectedIds.has(agent.id);
                  return (
                    <div
                      key={agent.id}
                      role='button'
                      tabIndex={0}
                      className='flex cursor-pointer items-center justify-between rounded-[6px] bg-black-clear-4-v2 px-3 py-2.5 hover:bg-black-clear-6-v2'
                      onClick={() => handleToggle(agent.id)}
                      onKeyDown={event => handleRowKeyDown(event, agent.id)}
                    >
                      <div className='flex items-center gap-2'>
                        <Icon className='h-5 w-5 shrink-0' />
                        <span className='text-[13px] font-medium leading-5 text-black-clear-85-v2'>
                          {agent.label}
                        </span>
                      </div>
                      <Checkbox
                        size='sm'
                        isSelected={checked}
                        aria-label={agent.label}
                        onClick={event => {
                          event.stopPropagation();
                        }}
                        onValueChange={() => handleToggle(agent.id)}
                      />
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className='rounded-[6px] bg-black-clear-4-v2 px-4 py-5 text-center text-[13px] leading-5 text-black-clear-45-v2'>
              <Trans>No CLI agents found on your computer</Trans>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
});

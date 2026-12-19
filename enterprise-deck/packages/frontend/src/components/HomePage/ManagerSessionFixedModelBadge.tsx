import { getContextScopedAgentModels } from '@/utils/modelLookup';
import { getTeamApiKeyAgentModels } from '@/utils/teamApiKeyModels';
import { observer } from 'mobx-react-lite';
import type { ChatboxData } from '@/components/Chatbox/ChatboxData';
import type { InputboxActionTelemetryContext } from '@/components/Chatbox/logChatbox';
import { AgentModelSelector } from '@/components/Chatbox/Toolbar/AgentModelSelector';
import { appController } from '@/models/AppController';

interface ManagerSessionFixedModelBadgeProps {
  chatboxData: ChatboxData;
  className?: string;
  isCompact?: boolean;
  getTelemetryContext?: () => InputboxActionTelemetryContext;
}

export const ManagerSessionFixedModelBadge = observer(function ManagerSessionFixedModelBadge({
  chatboxData,
  className,
  isCompact,
  getTelemetryContext,
}: ManagerSessionFixedModelBadgeProps) {
  return (
    <AgentModelSelector
      chatboxData={chatboxData}
      page='manager'
      isCompact={isCompact}
      triggerClassName={className}
      getTelemetryContext={getTelemetryContext}
      externalAgentsEnabled={false}
      onBeforeSelect={async option => {
        if (option.type !== 'single' || !option.isCustom) return false;
        const configuredKeys = new Set([
          ...getContextScopedAgentModels(appController.agentModels ?? [], appController.user.currentContext),
          ...getTeamApiKeyAgentModels(appController.teamApiKeyProviders ?? [], appController.user.currentContext),
        ].filter(model => model.enabled !== false && model.isCustom === true).map(model => model.key));
        const workers = appController.settings?.managerModels?.workerAllowedModels.filter(key => configuredKeys.has(key)) ?? [];
        await appController.updateSettings({
          managerModels: {
            ...appController.settings?.managerModels,
            primaryModel: option.modelKey,
            managerAllowedModels: [option.modelKey],
            workerAllowedModels: workers.length ? workers : [option.modelKey],
            workerMode: 'manual',
          },
        });
        return true;
      }}
    />
  );
});

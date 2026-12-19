import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import type { AgentModelIcon } from '@verdent/main/types';
import { observer } from 'mobx-react-lite';
import { useRef } from 'react';
import { ChannelTypeIcon } from '@/components/HomePage/ChannelTypeIcon';
import type { AvatarColor } from '@/components/SettingsPage/AnimatedAvatar';
import ShinyText from '@/components/ShinyText';
import { appController } from '@/models/AppController';
import { personalizationStore } from '@/models/PersonalizationStore';
import { useChatMessageContext } from '../../../hooks/useChatMessageContext';
import { AssistantAvatar } from './AssistantAvatar';

function resolveCliAgentInfo(
  agentModel: string | undefined,
): { name: string; icon: AgentModelIcon } | undefined {
  if (!agentModel) return undefined;
  const model = appController.agentModels?.find(candidate => candidate.key === agentModel);
  if (!model || model.source !== 'cli') return undefined;
  return { name: model.cliAgentDisplayName ?? model.label, icon: model.icon };
}

interface AssistantTurnHeaderProps {
  agentModel?: string;
  turnWip?: boolean;
  isActivelyStreaming?: boolean;
  hasVisibleProcessContent?: boolean;
}

export const AssistantTurnHeader = observer(function AssistantTurnHeader({
  agentModel,
  turnWip = false,
  isActivelyStreaming = false,
  hasVisibleProcessContent = false,
}: AssistantTurnHeaderProps) {
  useLingui();
  const {
    session,
    managerMode,
    managerSession,
    sessionRoleName,
    sessionAvatarColor,
    sessionCustomAvatar,
  } = useChatMessageContext();
  const isChannelSession = !!session.gatewayChannelId;
  const roleName = managerMode
    ? sessionRoleName || session.name || personalizationStore.roleName
    : undefined;
  const avatarColor = managerMode
    ? ((sessionAvatarColor || (isChannelSession ? 'green' : personalizationStore.avatarColor)) as
        | AvatarColor
        | 'custom')
    : undefined;
  const customAvatar = managerMode
    ? sessionCustomAvatar || (isChannelSession ? '' : personalizationStore.customAvatar)
    : undefined;
  const selectedChannel = managerSession?.selectedGatewayChannel;
  const sessionChannel = isChannelSession
    ? managerSession?.getGatewayChannelBySessionId(session.id)
    : undefined;
  const channelType = selectedChannel?.channelType ?? sessionChannel?.channelType;
  const channelIcon =
    managerMode && channelType ? (
      <ChannelTypeIcon channelType={channelType} className='w-full h-full' />
    ) : undefined;
  const cliAgentInfo = !managerMode ? resolveCliAgentInfo(agentModel) : undefined;
  const hasStartedProcessRef = useRef(hasVisibleProcessContent);

  if (hasVisibleProcessContent) {
    hasStartedProcessRef.current = true;
  }

  const showInitialRequestLoading =
    (turnWip || isActivelyStreaming) && !hasStartedProcessRef.current;
  const displayName = cliAgentInfo?.name ?? roleName;

  return (
    <div
      role={showInitialRequestLoading ? 'status' : undefined}
      aria-live={showInitialRequestLoading ? 'polite' : undefined}
      data-testid={showInitialRequestLoading ? 'initial-request-loading' : undefined}
      className='flex min-h-[22px] items-center gap-1'
    >
      <AssistantAvatar
        name={displayName}
        avatarColor={avatarColor}
        customAvatar={customAvatar}
        size={22}
        modelIcon={cliAgentInfo?.icon}
        channelIcon={channelIcon}
        animated
        useWebp
        showName={false}
      />
      {showInitialRequestLoading ? (
        <ShinyText className='text-[14px] font-semibold'>
          {displayName ?? 'Verdent'} {t`Generating`}
        </ShinyText>
      ) : (
        <div className='text-[14px] font-semibold leading-[20px] text-black-clear-100-v2'>
          {displayName ?? 'Verdent'}
        </div>
      )}
    </div>
  );
});

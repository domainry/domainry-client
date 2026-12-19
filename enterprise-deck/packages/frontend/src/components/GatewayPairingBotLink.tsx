import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import type {
  ChannelType,
  GatewayPairingBotLink as GatewayPairingBotLinkType,
} from '@verdent/shared';

import { ipcService } from '../services/IPCService';
import { GuideOpenButton } from './GuideOpenButton';

interface GatewayPairingBotLinkProps {
  channelType: ChannelType;
  pairingBotLink?: GatewayPairingBotLinkType;
  className?: string;
  variant?: 'button' | 'inline';
}

export function GatewayPairingBotLink({
  channelType,
  pairingBotLink,
  className,
  variant = 'button',
}: GatewayPairingBotLinkProps) {
  useLingui();

  if (!pairingBotLink) {
    return null;
  }

  const label = getOpenButtonLabel(channelType, pairingBotLink.label);

  return variant === 'inline' ? (
    <button
      type='button'
      className={
        className ??
        'text-status-info-info-v2 hover:underline cursor-pointer bg-transparent border-none p-0 text-inherit font-medium'
      }
      onClick={() => ipcService.file.openExternal(pairingBotLink.url)}
    >
      {label}
    </button>
  ) : (
    <div className={className}>
      <GuideOpenButton
        label={label}
        onPress={() => ipcService.file.openExternal(pairingBotLink.url)}
      />
    </div>
  );
}

function getOpenButtonLabel(channelType: ChannelType, targetLabel: string): string {
  if (channelType === 'telegram') {
    return `${t`Open`} ${targetLabel} ${t`in Telegram`}`;
  }
  if (channelType === 'slack') {
    return `${t`Open`} ${targetLabel} ${t`in Slack`}`;
  }
  if (channelType === 'feishu') {
    return `${t`Open`} ${targetLabel} ${t`in Feishu`}`;
  }
  return `${t`Open`} ${targetLabel}`;
}

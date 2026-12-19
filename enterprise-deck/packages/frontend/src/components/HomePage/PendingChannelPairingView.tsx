import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Button, Input } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';

import { appController } from '../../models/AppController';
import type { PendingPairingChannel } from '../../models/GatewayModel';
import { personalizationStore } from '../../models/PersonalizationStore';
import { ipcService } from '../../services/IPCService';
import { LinePairingQrCode } from '../LinePairingQrCode';
import { Motion } from '../Motion';
import { DEFAULT_PRESET_AVATAR, PresetAvatar, type AvatarColor } from '../SettingsPage/PresetAvatar';
import { toastController } from '../Toast';
import { GUIDE_STEP_CONTENT_OFFSET_CLASS } from './channelSetupFormStyles';
import { CHANNEL_SETUP_META, isConfigurableChannelType } from './channelSetupMeta';
import {
  logIMChannelClick,
  type IMChannelTelemetryExt,
} from './logIMChannel';
import { getPendingChannelSourceLabel } from '../../utils/pendingPairingLabels';

interface PendingChannelPairingViewProps {
  channel: PendingPairingChannel;
  className?: string;
}

function getPendingChannelPrimaryLabel(channel: PendingPairingChannel): string {
  const senderLabel = channel.sender.displayName ?? channel.sender.id;
  const targetLabel = channel.target.displayName ?? channel.target.id;
  return targetLabel && targetLabel !== senderLabel ? targetLabel : senderLabel;
}

function getPendingChannelSecondaryLabel(channel: PendingPairingChannel): string | null {
  const senderLabel = channel.sender.displayName ?? channel.sender.id;
  const targetLabel = channel.target.displayName ?? channel.target.id;
  if (!targetLabel || targetLabel === senderLabel) {
    return null;
  }
  return senderLabel;
}

function normalizePendingPairingCodeInput(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function resolvePairingOpenId(
  channel: PendingPairingChannel,
  result: { senderId: string; chatId?: string; sessionType?: string; conversationId?: string },
): string {
  if (result.conversationId) {
    return result.conversationId;
  }
  if (result.sessionType === 'bot_dm' || channel.sessionType === 'bot_dm') {
    return result.senderId;
  }
  return result.chatId || channel.target.id || result.senderId;
}

function resolvePendingChatType(sessionType?: string): IMChannelTelemetryExt['chat_type'] {
  if (sessionType === 'group' || sessionType === 'channel') return 'group';
  return undefined;
}

function ChannelIcon({ channelType }: { channelType: string }) {
  if (isConfigurableChannelType(channelType)) {
    const Icon = CHANNEL_SETUP_META[channelType].icon;
    return <Icon className='w-[32px] h-[32px] flex-none' />;
  }
  return (
    <span className='w-[32px] h-[32px] flex-none rounded-full bg-black-clear-15-v2 text-[14px] leading-[32px] text-center text-black-clear-55-v2'>
      {channelType[0]?.toUpperCase()}
    </span>
  );
}

function ManagerLinkedAvatar({ sessionId }: { sessionId: string }) {
  const sessionAvatar = personalizationStore.getSessionAvatar(sessionId);
  const avatarColor = (sessionAvatar?.avatarColor || personalizationStore.avatarColor) as
    | AvatarColor
    | 'custom';
  const customAvatar = sessionAvatar?.customAvatar || personalizationStore.customAvatar;

  if (avatarColor === 'custom' && customAvatar) {
    return (
      <img
        src={customAvatar}
        alt='avatar'
        className='size-[18px] shrink-0 rounded-full object-cover'
      />
    );
  }

  return (
    <PresetAvatar
      avatar={avatarColor === 'custom' ? DEFAULT_PRESET_AVATAR : avatarColor}
      size={18}
      className='shrink-0 rounded-full object-cover'
    />
  );
}

export const PendingChannelPairingView = observer(function PendingChannelPairingView({
  channel,
  className,
}: PendingChannelPairingViewProps) {
  useLingui();
  const [pairingCode, setPairingCode] = useState(() =>
    normalizePendingPairingCodeInput(channel.code),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const canSubmit = pairingCode.trim().length > 0;
  const waitingForMessageDelivery = appController.gateway.isPendingPairingApproved(channel.id);
  const showSuccess = success || waitingForMessageDelivery;
  const senderLabel = channel.sender.displayName ?? channel.sender.id;
  const primaryLabel = getPendingChannelPrimaryLabel(channel);
  const secondaryLabel = getPendingChannelSecondaryLabel(channel);
  const sourceLabel = getPendingChannelSourceLabel(channel);
  const activeBot = appController.gateway.bindingsConfig.managerBots.find(
    binding =>
      binding.status === 'active' &&
      binding.channelType === channel.channelType &&
      binding.accountId === channel.accountId,
  );
  const linkedManagerSession =
    appController.managerSession.managerSessions.find(
      session => session.id === activeBot?.managerSessionId,
    ) ??
    appController.managerSession.managerSessions.find(session => session.id === channel.accountId);
  const linkedManagerName = linkedManagerSession
    ? personalizationStore.getSessionRoleName(linkedManagerSession.id) || linkedManagerSession.name
    : null;
  const pairingStarterLabel = linkedManagerName ?? senderLabel;
  const buildTelemetryExt = (): IMChannelTelemetryExt => ({
    channel_type: isConfigurableChannelType(channel.channelType) ? channel.channelType : undefined,
    manager_id: linkedManagerSession?.id,
    manager_name: linkedManagerName ?? undefined,
    manager_session_id: linkedManagerSession?.id,
    channel_id: channel.target.id,
    channel_name: primaryLabel,
    chat_type: resolvePendingChatType(channel.sessionType),
    connection_id: activeBot?.id,
  });

  useEffect(() => {
    if (!linkedManagerSession) return;
    let cancelled = false;
    void ipcService.file
      .readManagerPersonalizationForSession(linkedManagerSession.id)
      .then(snapshot => {
        if (cancelled) return;
        personalizationStore.setSessionAvatar(
          linkedManagerSession.id,
          snapshot.avatar || 'green',
          snapshot.customAvatar,
        );
        personalizationStore.setSessionRoleName(
          linkedManagerSession.id,
          snapshot.roleName || linkedManagerSession.name,
        );
      });
    return () => {
      cancelled = true;
    };
  }, [linkedManagerSession]);

  useEffect(() => {
    setPairingCode(normalizePendingPairingCodeInput(channel.code));
    setError(null);
    setSuccess(false);
  }, [channel.code, channel.id]);

  const handleCancel = () => {
    logIMChannelClick('connect_cancel', buildTelemetryExt());
    appController.gateway.removePendingPairing(channel.id);
  };

  const handleVerify = async () => {
    if (!canSubmit || waitingForMessageDelivery) return;
    logIMChannelClick('connect_submit', buildTelemetryExt());
    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      await appController.managerSession.ensureReady({ createIfMissing: true });
      const result = await ipcService.gateway.approvePairingCode(
        normalizePendingPairingCodeInput(pairingCode),
        linkedManagerSession ? { managerSessionId: linkedManagerSession.id } : undefined,
      );
      if (!result) {
        setError(t`Invalid or expired pairing code, please try again.`);
        return;
      }
      appController.gateway.markPendingPairingApproved(channel.id);

      // Remove the pending card immediately so the PendingPairingView
      // unmounts right away — no flash of the pairing form while waiting
      // for the session to appear.
      const openId = resolvePairingOpenId(channel, result);
      appController.gateway.completePendingPairing(result.channelType, openId);

      // Refresh + navigate in background; the pending view is already gone.
      await appController.gateway.refresh();
      toastController.success({ title: t`Pairing successful` });
      await appController.managerSession.waitAndOpenGatewayChannelByPairingId(
        result.channelType,
        openId,
        {
          sessionId: result.sessionId,
          requireSession: true,
          accountId: result.accountId || channel.accountId,
        },
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Motion
      className={
        className ??
        'flex-1 min-w-0 flex flex-col h-full rounded-[6px] border-[0.5px] border-border-clear-15-10-v2 bg-background-deck-module-background-v2 shadow-[0px_0px_4px_0px_rgba(0,0,0,0.08)]'
      }
      initial={{ opacity: 0, x: 30 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className='flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-4 pt-8'>
        <div className='mx-auto flex w-full max-w-[752px] flex-col gap-3'>
          {/* Header: channel icon + title/description */}
          <div className='mb-5 flex flex-col items-center gap-3 text-center'>
            <ChannelIcon channelType={channel.channelType} />
            <div className='flex flex-col items-center gap-1'>
              <h3 className='text-[16px] font-semibold leading-[150%] text-black-clear-85-v2'>
                <Trans>Pending Pairing</Trans>
              </h3>
              <p className='text-[13px] leading-[150%] text-black-clear-45-v2'>
                {sourceLabel && sourceLabel !== pairingStarterLabel ? (
                  <Trans>
                    Received a message in {sourceLabel} from {pairingStarterLabel}. Enter the
                    pairing code to verify before starting a conversation.
                  </Trans>
                ) : (
                  <Trans>
                    Received a message from {primaryLabel}. Enter the pairing code to verify before
                    starting a conversation.
                  </Trans>
                )}
              </p>
            </div>
          </div>

          {linkedManagerSession && linkedManagerName && (
            <div className='flex flex-col gap-1 rounded-[12px] border-[0.5px] border-border-clear-15-10-v2 bg-background-feed-AI-background-v2 px-5 py-4'>
              <div className='flex items-center gap-1.5 text-[14px] font-semibold leading-[150%] text-black-clear-85-v2'>
                <Trans>Manager Linked:</Trans>
                <ManagerLinkedAvatar sessionId={linkedManagerSession.id} />
                <span className='min-w-0 truncate'>{linkedManagerName}</span>
              </div>
              <p className='text-[13px] leading-[150%] text-black-clear-45-v2'>
                <Trans>Linking a Manager will sync all of their information</Trans>
              </p>
            </div>
          )}

          {/* Form card */}
          <div className='rounded-[12px] border-[0.5px] border-border-clear-15-10-v2 bg-background-feed-AI-background-v2 px-5 py-[22px]'>
            <div className='flex flex-col items-end gap-6'>
              <div className='w-full max-w-[712px] flex flex-col gap-4'>
                {/* Channel source + help text */}
                <div className='flex flex-col gap-1'>
                  <p className='text-[16px] font-semibold leading-[150%] text-black-clear-85-v2'>
                    {secondaryLabel ? (
                      <Trans>From channel: {primaryLabel}</Trans>
                    ) : (
                      <Trans>From: {primaryLabel}</Trans>
                    )}
                  </p>
                  <p className='text-[14px] leading-[150%] text-black-clear-45-v2'>
                    <Trans>
                      The bot has sent a pairing code to the sender. Enter the received code below to
                      complete verification.
                    </Trans>
                  </p>
                </div>

                {channel.channelType === 'line' && <LinePairingQrCode binding={activeBot} />}

                {/* Pairing code input */}
                <div className='flex flex-col gap-2'>
                  <label
                    htmlFor='pending-channel-pairing-code'
                    className='text-[14px] leading-[150%] text-black-clear-85-v2'
                  >
                    <Trans>Pairing code</Trans>
                  </label>
                  <Input
                    size={32}
                    id='pending-channel-pairing-code'
                    placeholder={t`Enter the 8-character code from the bot reply`}
                    value={pairingCode}
                    onValueChange={value =>
                      setPairingCode(normalizePendingPairingCodeInput(value))
                    }
                    isDisabled={loading || showSuccess}
                    inputMode='text'
                    autoCapitalize='characters'
                    autoComplete='one-time-code'
                    isInvalid={!!error}
                    maxLength={8}
                  />
                </div>
              </div>

              {error && (
                <div
                  className={`w-full max-w-[712px] ${GUIDE_STEP_CONTENT_OFFSET_CLASS} flex flex-col gap-1 text-[14px] leading-[150%] text-status-error-error-v2`}
                >
                  <div>{error}</div>
                </div>
              )}

              {showSuccess && (
                <div className='w-full max-w-[712px] text-[14px] font-medium leading-[150%] text-status-success-success-v2'>
                  {waitingForMessageDelivery ? (
                    <Trans>Pairing successful. Waiting for the first message to arrive…</Trans>
                  ) : (
                    <Trans>Pairing successful!</Trans>
                  )}
                </div>
              )}

              {/* Action buttons */}
              <div className='flex items-center justify-end gap-2'>
                <Button
                  variant='secondary'
                  size='md'
                  onPress={handleCancel}
                  isDisabled={loading || showSuccess}
                >
                  <Trans>Cancel</Trans>
                </Button>
                <Button
                  variant='primary'
                  size='md'
                  onPress={handleVerify}
                  isLoading={loading}
                  isDisabled={!canSubmit || showSuccess}
                >
                  <Trans>Verify</Trans>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Motion>
  );
});

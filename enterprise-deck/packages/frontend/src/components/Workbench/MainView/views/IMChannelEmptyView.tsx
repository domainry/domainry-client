import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  OverlayScroll,
} from '@verdent/design';
import { ChannelsIcon, DeleteIcon } from '@verdent/design/icons';
import { Button as V2Button } from '@verdent/design/v2';
import type { GatewayConversationBinding, GatewayManagerBotBinding } from '@verdent/shared';
import clsx from 'clsx';
import { Plus } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { type FC, useEffect, useRef, useState } from 'react';

import imChannelHeroDark from '@/assets/im-channel/hero-dark.png';
import imChannelHeroLight from '@/assets/im-channel/hero-light.png';
import {
  CHANNEL_SETUP_META,
  type ConfigurableChannelType,
} from '@/components/HomePage/channelSetupMeta';
import {
  type IMChannelConnectionStatus,
  type IMChannelTelemetryExt,
  logIMChannelClick,
  logIMChannelDisplay,
} from '@/components/HomePage/logIMChannel';
import { type AvatarColor, PresetAvatar } from '@/components/SettingsPage/PresetAvatar';
import { useTheme } from '@/components/ThemeContext';
import {
  AlertIcon,
  DiscordColorIcon,
  FeishuColorIcon,
  SlackColorIcon,
  TelegramColorIcon,
} from '@/generated/icons';
import { appController } from '@/models/AppController';
import { personalizationStore } from '@/models/PersonalizationStore';
import { LineColorIcon } from '@/components/HomePage/LineColorIcon';
import type { MainRouteView } from '../../types';
import { MainTitleBar } from '../MainTitleBar';
import { getLinkedConversationDisplayName } from './imChannelLinkedLabels';

const CHANNEL_ITEMS: Array<{
  type: ConfigurableChannelType;
  description?: string;
  icon: FC<{ className?: string }>;
}> = [
  {
    type: 'slack',
    description: 'Receive and reply to messages via Slack bot',
    icon: SlackColorIcon,
  },
  {
    type: 'telegram',
    description: 'Receive and reply to messages via Telegram bot',
    icon: TelegramColorIcon,
  },
  {
    type: 'feishu',
    description: 'Receive and reply to messages via Feishu bot',
    icon: FeishuColorIcon,
  },
  {
    type: 'discord',
    description: 'Receive and reply to messages via Discord bot',
    icon: DiscordColorIcon,
  },
  {
    type: 'line',
    icon: LineColorIcon,
  },
];

export const IMChannelEmptyView: MainRouteView<'im-channel-empty'> = observer(
  function IMChannelEmptyView({ model }) {
    useLingui();
    const bindingGroups = buildLinkedChannelGroups();
    const hasLinkedChannels = bindingGroups.length > 0;
    const pageDisplayLoggedRef = useRef(false);

    const getConnectionStatus = (channelType: ConfigurableChannelType): IMChannelConnectionStatus =>
      bindingGroups.some(group => group.channelType === channelType) ? 'linked' : 'unlinked';
    const getConnectedCount = (channelType: ConfigurableChannelType) =>
      bindingGroups.filter(group => group.channelType === channelType).length;

    useEffect(() => {
      if (pageDisplayLoggedRef.current) return;
      pageDisplayLoggedRef.current = true;
      logIMChannelDisplay('page', {
        connected_count: bindingGroups.length,
      });
      for (const item of CHANNEL_ITEMS) {
        logIMChannelDisplay('channel', {
          connected_count: getConnectedCount(item.type),
          channel_type: item.type,
          connection_status: getConnectionStatus(item.type),
        });
      }
    }, [bindingGroups.length]);

    const openChannelSetup = (channelType: ConfigurableChannelType) => {
      logIMChannelClick('link_channel', {
        channel_type: channelType,
      });
      model.openMain('channel-setup', { channelType });
    };

    return (
      <div className='relative flex h-full w-full flex-col overflow-hidden'>
        <div className='absolute inset-x-0 top-0 z-10'>
          <MainTitleBar model={model} />
        </div>
        <OverlayScroll
          mode='thin'
          options={{ overflow: { y: 'scroll', x: 'hidden' } }}
          className='min-h-0 flex-1 px-6'
        >
          <div className='mx-auto flex w-full max-w-[752px] flex-col items-center pb-6 pt-[48px]'>
            <IMChannelIntro />
            {hasLinkedChannels ? (
              <LinkedChannelsOverview
                groups={bindingGroups}
                onSelectChannel={openChannelSetup}
              />
            ) : (
              <div className='mt-[18px] flex w-full flex-col gap-2'>
                {CHANNEL_ITEMS.map(item => (
                  <ChannelCard
                    key={item.type}
                    type={item.type}
                    description={
                      item.type === 'line'
                        ? t`Receive and reply to messages via LINE Official Account`
                        : (item.description ?? '')
                    }
                    icon={item.icon}
                    onLink={() => openChannelSetup(item.type)}
                  />
                ))}
              </div>
            )}
          </div>
        </OverlayScroll>
      </div>
    );
  },
);

function IMChannelIntro() {
  const { theme } = useTheme();
  const heroSrc = theme === 'light' ? imChannelHeroLight : imChannelHeroDark;

  return (
    <div className='relative h-[215px] w-full overflow-visible'>
      <img
        src={heroSrc}
        alt=''
        className='absolute left-1/2 top-[-76px] size-[298px] -translate-x-1/2 object-contain'
        draggable={false}
      />
      <div className='absolute left-1/2 top-[137px] flex w-full max-w-[434px] -translate-x-1/2 flex-col items-center gap-2 text-center'>
        <h1 className='text-[18px] font-semibold leading-7 text-black-clear-85-v2'>
          <Trans>Channels</Trans>
        </h1>
        <p className='text-[12px] leading-[18px] text-black-clear-45-v2'>
          <Trans>
            Configure messaging platforms where your Managers will engage with users. LINE
            messages are delivered through Verdent's integration service.
          </Trans>
        </p>
      </div>
    </div>
  );
}

function ChannelCard({
  type,
  description,
  icon: Icon,
  onLink,
}: {
  type: ConfigurableChannelType;
  description: string;
  icon: FC<{ className?: string }>;
  onLink: () => void;
}) {
  const label = CHANNEL_SETUP_META[type].label;
  return (
    <div className='flex h-[66px] w-full items-center gap-[10px] rounded-[12px] border-[0.5px] border-black/[0.08] bg-background-feed-AI-background-v2 p-3 dark:border-white/[0.06]'>
      <div className='flex h-[42px] min-w-0 flex-1 items-center gap-3'>
        <Icon className='size-7 shrink-0' />
        <div className='flex min-w-0 flex-1 flex-col gap-1'>
          <p className='truncate text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
            {label}
          </p>
          <p className='truncate text-[12px] leading-4 text-black-clear-45-v2'>{description}</p>
        </div>
      </div>
      <button
        type='button'
        className='flex h-8 min-w-[60px] items-center justify-center rounded-[4px] bg-button-solid-brand-v2 px-4 text-[13px] font-semibold leading-5 text-[#ffffff] transition-colors hover:bg-button-solid-brand-hover-v2'
        aria-label={t`Link ${label}`}
        onClick={onLink}
      >
        <Trans>Link</Trans>
      </button>
    </div>
  );
}

function LinkedChannelsOverview({
  groups,
  onSelectChannel,
}: {
  groups: LinkedChannelGroup[];
  onSelectChannel: (channelType: ConfigurableChannelType) => void;
}) {
  const [channelMenuOpen, setChannelMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!channelMenuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      setChannelMenuOpen(false);
    };

    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [channelMenuOpen]);

  return (
    <>
      <div className='mt-[18px] flex h-[62px] w-full items-center gap-[10px] rounded-[12px] border-[0.5px] border-black/[0.08] bg-background-feed-AI-background-v2 p-3 dark:border-white/[0.06]'>
        <div className='flex min-w-0 flex-1 flex-col gap-0'>
          <p className='truncate text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
            <Trans>Connect more channels</Trans>
          </p>
          <p className='truncate text-[12px] leading-4 text-black-clear-45-v2'>
            <Trans>Managers can connect multiple channels</Trans>
          </p>
        </div>
        <div ref={menuRef} className='relative shrink-0'>
          <V2Button
            variant='brand'
            size='md'
            className='!font-normal !text-[#ffffff] [&_*]:!font-normal [&_*]:!text-[#ffffff] [&_svg]:!text-[#ffffff]'
            aria-haspopup='menu'
            aria-expanded={channelMenuOpen}
            onPress={() => setChannelMenuOpen(open => !open)}
            startContent={<Plus className='size-[15px]' />}
          >
            <Trans>Link</Trans>
          </V2Button>
          {channelMenuOpen && (
            <div className='popover-dropdown absolute right-0 top-[38px] z-20 w-[200px]'>
              <div role='menu' className='flex flex-col gap-0.5'>
                {CHANNEL_ITEMS.map((item, index) => (
                  <button
                    key={item.type}
                    type='button'
                    role='menuitem'
                    className={clsx(
                      'flex h-[30px] w-full items-center gap-1.5 rounded-[8px] px-1.5 text-left text-[12px] font-medium leading-[18px] text-black-clear-85-v2 hover:bg-black-clear-4-v2',
                      index === 0 && 'bg-black-clear-4-v2',
                    )}
                    onClick={() => {
                      setChannelMenuOpen(false);
                      onSelectChannel(item.type);
                    }}
                  >
                    <item.icon className='size-4 shrink-0' />
                    <span className='truncate'>{CHANNEL_SETUP_META[item.type].label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      <div className='my-4 flex w-full items-center gap-3'>
        <div className='h-px min-w-0 flex-1 bg-black-clear-4-v2' />
        <span className='text-[12px] leading-[18px] text-black-clear-45-v2'>
          <Trans>Linked</Trans>
        </span>
        <div className='h-px min-w-0 flex-1 bg-black-clear-4-v2' />
      </div>
      <div className='flex w-full flex-col gap-2'>
        {groups.map(group => (
          <LinkedChannelGroupCard
            key={`${group.channelType}:${group.managerSessionId}`}
            group={group}
            isOnlyBot={groups.length <= 1}
          />
        ))}
      </div>
    </>
  );
}

function LinkedChannelGroupCard({
  group,
  isOnlyBot,
}: {
  group: LinkedChannelGroup;
  isOnlyBot: boolean;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const deleteEntryLoggedRef = useRef(false);
  const meta = getChannelItemMeta(group.channelType);
  const manager = group.managerSessionId
    ? appController.managerSession.managerSessions.find(session => session.id === group.managerSessionId)
    : appController.managerSession.managerSessions[0];
  const managerName = manager
    ? personalizationStore.getSessionRoleName(manager.id)
    : t`Manager`;
  const managerAvatar = manager
    ? personalizationStore.getSessionAvatar(manager.id)
    : undefined;
  const avatarColor = (managerAvatar?.avatarColor || personalizationStore.avatarColor) as AvatarColor;
  const Icon = meta.icon;
  const telemetryExt = getLinkedChannelGroupTelemetryExt(group, managerName);

  useEffect(() => {
    if (!confirmOpen) {
      deleteEntryLoggedRef.current = false;
      return;
    }
    if (deleteEntryLoggedRef.current) return;
    deleteEntryLoggedRef.current = true;
    logIMChannelClick('delete_entry', telemetryExt);
  }, [confirmOpen, telemetryExt]);

  return (
    <div className='flex w-full flex-col rounded-[12px] border-[0.5px] border-black/[0.08] bg-background-feed-AI-background-v2 p-3 dark:border-white/[0.06]'>
      <div className='flex items-center gap-2 border-b border-black-clear-4-v2 pb-3'>
        <Icon className='size-7 shrink-0' />
        <div className='flex min-w-0 flex-1 flex-col gap-1'>
          <p className='truncate text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
            {meta.label}
          </p>
          <div className='flex min-w-0 items-center gap-1 text-[12px] leading-4'>
            <span className='shrink-0 text-black-clear-45-v2'>
              <Trans>Linked to Manager:</Trans>
            </span>
            {managerAvatar?.avatarColor === 'custom' && managerAvatar.customAvatar ? (
              <img
                src={managerAvatar.customAvatar}
                alt=''
                className='size-4 shrink-0 rounded-full object-cover'
              />
            ) : (
              <PresetAvatar avatar={avatarColor} size={16} />
            )}
            <span className='truncate text-black-clear-85-v2'>{managerName}</span>
          </div>
        </div>
        <span className='flex h-5 shrink-0 items-center gap-1 rounded-[3px] px-[6px] text-[12px] leading-[18px] text-button-solid-brand-v2'>
          <ChannelsIcon size={14} />
          <Trans>Linked</Trans>
        </span>
        <button
          type='button'
          className='flex size-5 shrink-0 items-center justify-center rounded-[4px] text-black-clear-45-v2 hover:bg-black-clear-4-v2 hover:text-black-clear-85-v2'
          aria-label={t`Disconnect bot`}
          onClick={() => {
            setConfirmOpen(true);
          }}
        >
          <DeleteIcon size={14} />
        </button>
      </div>
      <div className='flex flex-col pt-2'>
        {group.conversationBindings.length > 0 ? (
          group.conversationBindings.map(binding => (
            <LinkedConversationRow
              key={binding.id}
              binding={binding}
              willDeleteBot={group.conversationBindings.length <= 1}
            />
          ))
        ) : (
          <p className='py-1 text-[12px] leading-5 text-black-clear-45-v2'>
            <Trans>Connected. Conversations will appear after the first message.</Trans>
          </p>
        )}
      </div>
      <DisconnectChannelConfirmModal
        isOpen={confirmOpen}
        onOpenChange={setConfirmOpen}
        telemetryExt={telemetryExt}
        onConfirm={async () => {
          await appController.gateway.disconnectManagerBot(group.botBinding.id);
        }}
      />
    </div>
  );
}

const LinkedConversationRow = observer(function LinkedConversationRow({
  binding,
  willDeleteBot,
}: {
  binding: GatewayConversationBinding;
  willDeleteBot: boolean;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const deleteEntryLoggedRef = useRef(false);
  const displayName = getLinkedConversationDisplayName(
    binding,
    appController.managerSession.gatewayChannels,
  );
  const telemetryExt = getConversationTelemetryExt(binding, displayName);

  useEffect(() => {
    if (!confirmOpen) {
      deleteEntryLoggedRef.current = false;
      return;
    }
    if (deleteEntryLoggedRef.current) return;
    deleteEntryLoggedRef.current = true;
    logIMChannelClick('delete_entry', telemetryExt);
  }, [confirmOpen, telemetryExt]);

  return (
    <>
      <div className='flex h-8 items-center justify-between gap-3'>
        <div className='flex min-w-0 items-center gap-2'>
          <span className='flex h-4 min-w-[40px] items-center justify-center rounded-[3px] bg-black-clear-4-v2 px-1 text-[11px] leading-4 text-black-clear-45-v2'>
            {getSessionTypeLabel(binding)}
          </span>
          <span className='truncate text-[13px] leading-5 text-black-clear-85-v2'>{displayName}</span>
        </div>
        <button
          type='button'
          className='flex size-5 shrink-0 items-center justify-center rounded-[4px] text-black-clear-45-v2 hover:bg-black-clear-4-v2 hover:text-black-clear-85-v2'
          aria-label={t`Delete conversation`}
          onClick={() => {
            setConfirmOpen(true);
          }}
        >
          <DeleteIcon size={14} />
        </button>
      </div>
      <DeleteConversationConfirmModal
        isOpen={confirmOpen}
        onOpenChange={setConfirmOpen}
        willDeleteBot={willDeleteBot}
        telemetryExt={telemetryExt}
        onConfirm={async () => {
          await appController.gateway.removeConversationBindingOrBot(binding.id);
        }}
      />
    </>
  );
});

interface LinkedChannelGroup {
  channelType: string;
  managerSessionId: string;
  botBinding: GatewayManagerBotBinding;
  conversationBindings: GatewayConversationBinding[];
}

function buildLinkedChannelGroups(): LinkedChannelGroup[] {
  const config = appController.gateway.bindingsConfig;
  const activeBots = config.managerBots.filter(binding => binding.status === 'active');
  const activeConversations = config.conversationBindings.filter(binding => binding.status === 'active');
  const groups = new Map<string, LinkedChannelGroup>();

  // LINE is connected before any user sends a message. Keep its bot visible in
  // the Linked list while it has no conversation binding yet.
  for (const bot of activeBots) {
    if (bot.channelType !== 'line') continue;
    groups.set(bot.id, {
      channelType: bot.channelType,
      managerSessionId: bot.managerSessionId,
      botBinding: bot,
      conversationBindings: [],
    });
  }

  for (const binding of activeConversations) {
    const key = binding.botBindingId;
    const group = groups.get(key);
    if (group) {
      group.conversationBindings.push(binding);
      continue;
    }
    const bot = activeBots.find(item => item.id === binding.botBindingId);
    groups.set(key, {
      channelType: binding.channelType,
      managerSessionId: binding.managerSessionId,
      botBinding:
        bot ??
        ({
          id: binding.botBindingId,
          channelType: binding.channelType,
          accountId: binding.accountId,
          managerSessionId: binding.managerSessionId,
          status: 'active',
          createdAt: binding.createdAt,
          updatedAt: binding.updatedAt,
        } satisfies GatewayManagerBotBinding),
      conversationBindings: [binding],
    });
  }
  return Array.from(groups.values());
}

function DeleteConversationConfirmModal({
  isOpen,
  onOpenChange,
  willDeleteBot,
  telemetryExt,
  onConfirm,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  willDeleteBot: boolean;
  telemetryExt: IMChannelTelemetryExt;
  onConfirm: () => Promise<void>;
}) {
  return (
    <GatewayDeleteConfirmModal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t`Delete conversation?`}
      description={
        willDeleteBot
          ? t`Since this is the only remaining conversation, deleting it will also delete the bot.`
          : t`This user will no longer be able to interact with your agent. Any linked conversations will be removed. To reconnect, the user must authorize access again.`
      }
      confirmLabel={t`Delete`}
      telemetryExt={telemetryExt}
      onConfirm={onConfirm}
    />
  );
}

function DisconnectChannelConfirmModal({
  isOpen,
  onOpenChange,
  telemetryExt,
  onConfirm,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  telemetryExt: IMChannelTelemetryExt;
  onConfirm: () => Promise<void>;
}) {
  return (
    <GatewayDeleteConfirmModal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t`Disconnect bot?`}
      description={t`Disconnecting this bot will permanently remove all linked conversations.`}
      confirmLabel={t`Disconnect`}
      telemetryExt={telemetryExt}
      onConfirm={onConfirm}
    />
  );
}

function GatewayDeleteConfirmModal({
  isOpen,
  onOpenChange,
  title,
  description,
  confirmLabel,
  telemetryExt,
  onConfirm,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  telemetryExt: IMChannelTelemetryExt;
  onConfirm: () => Promise<void>;
}) {
  const [isDeleting, setIsDeleting] = useState(false);
  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      placement='center'
      classNames={{ closeButton: 'hidden' }}
    >
      <ModalContent className='flex max-w-[320px] items-center rounded-[6px] border border-black-clear-6-v2 bg-background-deck-overlay-modal-v2 px-4 pb-4 pt-5 shadow-[0px_4px_5px_rgba(0,0,0,0.1)] backdrop-blur-[15px]'>
        {onModalClose => (
          <>
            <ModalHeader className='flex flex-col items-center gap-2 px-0 pb-1 pt-0'>
              <AlertIcon className='size-6 text-yellow-500' />
              <span className='text-center text-sm font-semibold leading-[22px] text-black-clear-85-v2'>{title}</span>
            </ModalHeader>
            <ModalBody className='px-0 py-0 text-center text-xs leading-[18px] text-black-clear-45-v2'>
              {description}
            </ModalBody>
            <ModalFooter className='flex w-full flex-row gap-2 px-0 pb-0 pt-5'>
              <Button
                variant='light'
                onPress={() => {
                  logIMChannelClick('delete_cancel', telemetryExt);
                  onModalClose();
                }}
                isDisabled={isDeleting}
                className='h-8 min-w-[60px] flex-1 rounded-[4px] bg-black-clear-6-v2 px-4 py-1.5 text-[13px] font-semibold leading-5 text-black-clear-85-v2'
              >
                <Trans>Cancel</Trans>
              </Button>
              <Button
                isLoading={isDeleting}
                onPress={async () => {
                  logIMChannelClick('delete_confirm', telemetryExt);
                  setIsDeleting(true);
                  try {
                    await onConfirm();
                    onModalClose();
                  } finally {
                    setIsDeleting(false);
                  }
                }}
                className='h-8 min-w-[60px] flex-1 rounded-[4px] bg-button-solid-main-v2 px-4 py-1.5 text-[13px] font-semibold leading-5 text-white-clear-100-v2'
              >
                {confirmLabel}
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}

function getChannelItemMeta(channelType: string) {
  const item = CHANNEL_ITEMS.find(candidate => candidate.type === channelType);
  if (item) {
    return {
      label: CHANNEL_SETUP_META[item.type].label,
      icon: item.icon,
    };
  }
  return {
    label: channelType,
    icon: ChannelsIcon as FC<{ className?: string }>,
  };
}

function isConfigurableChannelTypeValue(channelType: string): channelType is ConfigurableChannelType {
  return CHANNEL_ITEMS.some(item => item.type === channelType);
}

function getIMChatType(sessionType?: string): IMChannelTelemetryExt['chat_type'] {
  if (sessionType === 'group' || sessionType === 'channel') return 'group';
  return undefined;
}

function getLinkedChannelGroupTelemetryExt(
  group: LinkedChannelGroup,
  managerName: string,
): IMChannelTelemetryExt {
  return {
    channel_type: isConfigurableChannelTypeValue(group.channelType) ? group.channelType : undefined,
    manager_id: group.managerSessionId,
    manager_name: managerName,
    manager_session_id: group.managerSessionId,
    connection_id: group.botBinding.id,
  };
}

function getConversationTelemetryExt(
  binding: GatewayConversationBinding,
  displayName: string,
): IMChannelTelemetryExt {
  return {
    channel_type: isConfigurableChannelTypeValue(binding.channelType)
      ? binding.channelType
      : undefined,
    manager_id: binding.managerSessionId,
    manager_session_id: binding.managerSessionId,
    channel_id: binding.conversationId,
    channel_name: displayName,
    chat_type: getIMChatType(binding.sessionType),
    connection_id: binding.id,
  };
}

function getSessionTypeLabel(binding: GatewayConversationBinding): string {
  const sessionType = binding.sessionType;
  if (sessionType === 'group' || sessionType === 'channel') return t`Group`;
  if (sessionType === 'thread') return t`Thread`;
  return t`Chat`;
}

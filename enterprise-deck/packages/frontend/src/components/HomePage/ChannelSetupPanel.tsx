import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { CheckIcon, ImageIcon } from '@verdent/design/icons';
import { Button, Input, LoadingLottie, Popover, PopoverTrigger } from '@verdent/design/v2';
import type { ChannelType, LineBotConnection, LineConnectErrorCode } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useTheme } from '../ThemeContext';

import slackStep1Img from '../../assets/guide-steps/slack-step-1.png';
import slackStep2Img from '../../assets/guide-steps/slack-step-2.png';
import slackStep3Img from '../../assets/guide-steps/slack-step-3.png';
import slackStep4Img from '../../assets/guide-steps/slack-step-4.png';
import { appController } from '../../models/AppController';
import { personalizationStore } from '../../models/PersonalizationStore';
import { getSlackManifestJson } from '../../data/slackAppManifest';

import { ipcEvent, ipcService } from '../../services/IPCService';
import { getDiscordInviteUrlFromToken } from '../../utils/discordInvite';
import { GatewayPairingBotLink } from '../GatewayPairingBotLink';
import { GuideCopyButton } from '../GuideCopyButton';
import { GuideOpenButton } from '../GuideOpenButton';
import { LinePairingQrCode } from '../LinePairingQrCode';
import { Motion } from '../Motion';
import { MenuItem, MenuPopoverContent } from '../common/PopoverMenu';
import { ImagePreviewModal } from '../RichTextEditor/ImageAttachment/ImagePreviewModal';
import { DiscordSetupGuide } from '../SettingsPage/DiscordSetupGuide';
import { FeishuSetupGuide } from '../SettingsPage/FeishuSetupGuide';
import { DEFAULT_PRESET_AVATAR, PresetAvatar, type AvatarColor } from '../SettingsPage/PresetAvatar';
import { TelegramSetupGuide } from '../SettingsPage/TelegramSetupGuide';
import { toastController } from '../Toast';
import { GUIDE_STEP_CONTENT_OFFSET_CLASS } from './channelSetupFormStyles';
import { CHANNEL_SETUP_META, type ConfigurableChannelType } from './channelSetupMeta';
import { LineSetupGuide } from './LineSetupGuide';
import { LineWebhookActivationGuide } from './LineWebhookActivationGuide';
import {
  logIMChannelClick,
  type IMChannelTelemetryExt,
} from './logIMChannel';

type SetupPhase = 'token' | 'webhook' | 'pairing';
type FeishuSetupMode = 'scan' | 'existing';
type FeishuRegistrationStatus = 'polling' | 'slow_down' | 'domain_switched' | 'connected';

const DEFAULT_SLACK_BOT_NAME = 'Slack Manager';
const DEFAULT_FEISHU_BOT_NAME = 'Feishu Manager';

interface ChannelSetupDraft {
  slackAppName: string;
  botToken: string;
  appToken: string;
  feishuAppId: string;
  feishuAppSecret: string;
  lineChannelAccessToken: string;
  lineChannelSecret: string;
  pairingCode: string;
}

interface LineConnectErrorCopy {
  title: string;
  description: string;
}

function resolveLineConnectErrorCode(error: unknown): LineConnectErrorCode {
  const errorCode = readStringProperty(error, 'errorCode');
  switch (errorCode) {
    case 'LINE_CONNECT_INVALID_REQUEST':
    case 'LINE_CHANNEL_ACCESS_TOKEN_INVALID':
    case 'LINE_CHANNEL_ACCESS_DENIED':
    case 'LINE_BOT_ALREADY_CONNECTED':
    case 'LINE_API_UNAVAILABLE':
    case 'LINE_CONNECT_FAILED':
      return errorCode;
    default:
      return 'LINE_CONNECT_FAILED';
  }
}

function getLineConnectErrorCopy(code: LineConnectErrorCode): LineConnectErrorCopy {
  switch (code) {
    case 'LINE_CONNECT_INVALID_REQUEST':
      return {
        title: t`Some required information is missing`,
        description: t`Check your Manager selection, Channel secret, and Channel access token, then try again.`,
      };
    case 'LINE_CHANNEL_ACCESS_TOKEN_INVALID':
      return {
        title: t`Couldn’t verify the Channel access token`,
        description: t`The Channel access token is incorrect or no longer valid. Copy a valid token from LINE Developers Console and try again.`,
      };
    case 'LINE_CHANNEL_ACCESS_DENIED':
      return {
        title: t`LINE denied access`,
        description: t`Check that Messaging API is enabled and that your LINE account has permission to manage this channel, then try again.`,
      };
    case 'LINE_BOT_ALREADY_CONNECTED':
      return {
        title: t`This LINE bot is already connected`,
        description: t`This bot is linked to another Verdent account. Disconnect it from that account or use another bot.`,
      };
    case 'LINE_API_UNAVAILABLE':
      return {
        title: t`LINE is temporarily unavailable`,
        description: t`We couldn’t reach LINE right now. Wait a few minutes and try again.`,
      };
    case 'LINE_CONNECT_FAILED':
      return {
        title: t`Couldn’t connect your LINE bot`,
        description: t`Something went wrong while saving the connection. Try again later. If the problem continues, contact support@verdent.ai.`,
      };
  }
}

function getDefaultSlackAppName(): string {
  return normalizeSlackBotNameInput(DEFAULT_SLACK_BOT_NAME);
}

function createEmptyChannelSetupDraft(): ChannelSetupDraft {
  return {
    slackAppName: getDefaultSlackAppName(),
    botToken: '',
    appToken: '',
    feishuAppId: '',
    feishuAppSecret: '',
    lineChannelAccessToken: '',
    lineChannelSecret: '',
    pairingCode: '',
  };
}

function createChannelSetupDraftMap(): Record<ConfigurableChannelType, ChannelSetupDraft> {
  return {
    slack: createEmptyChannelSetupDraft(),
    telegram: createEmptyChannelSetupDraft(),
    feishu: createEmptyChannelSetupDraft(),
    discord: createEmptyChannelSetupDraft(),
    line: createEmptyChannelSetupDraft(),
  };
}

function normalizePairingCodeInput(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function resolvePairingOpenId(
  result: { senderId: string; chatId?: string; sessionType?: string; conversationId?: string },
  pending?: { sessionType?: string; target?: { id: string } },
): string {
  if (result.conversationId) {
    return result.conversationId;
  }
  if (result.sessionType === 'bot_dm' || pending?.sessionType === 'bot_dm') {
    return result.senderId;
  }
  return result.chatId || pending?.target?.id || result.senderId;
}

function resolvePairingChatType(sessionType?: string): IMChannelTelemetryExt['chat_type'] {
  if (sessionType === 'group' || sessionType === 'channel') return 'group';
  return undefined;
}

function createFeishuRegistrationRequestId(): string {
  return `feishu-registration-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function isLikelyFeishuAppId(value: string): boolean {
  return /^cli_[A-Za-z0-9]{6,}$/.test(value.trim());
}

const SLACK_STEP_DOT_CLASS =
  'relative z-[1] shrink-0 w-[18px] h-[18px] rounded-full bg-black-clear-35-v2 text-white-clear-100-v2 text-[10px] leading-[18px] text-center font-semibold mt-px';
const SLACK_STEP_CONNECTOR_CLASS =
  'absolute left-[9px] top-[23.5px] bottom-[-12.5px] border-l border-dashed border-black-clear-15-v2';
const CHANNEL_INLINE_CODE_CLASS =
  'mx-1 inline box-decoration-clone rounded-[6px] bg-black-clear-6-v2 px-[6px] py-px font-mono text-[13px] font-semibold text-black-clear-85-v2';
const SLACK_STEP_IMAGES: Record<string, string> = {
  'slack-step-1': slackStep1Img,
  'slack-step-2': slackStep2Img,
  'slack-step-3': slackStep3Img,
  'slack-step-4': slackStep4Img,
};
const SLACK_BOT_NAME_MAX_LENGTH = 80;

function hasActiveConversationBinding(
  channelType: ConfigurableChannelType,
  managerSessionId: string | null,
): boolean {
  if (!managerSessionId) return false;
  return appController.gateway.bindingsConfig.conversationBindings.some(
    binding =>
      binding.status === 'active' &&
      binding.channelType === channelType &&
      binding.managerSessionId === managerSessionId,
  );
}

function hasActiveManagerBotBinding(
  channelType: ConfigurableChannelType,
  managerSessionId: string | null,
): boolean {
  if (!managerSessionId) return false;
  return appController.gateway.bindingsConfig.managerBots.some(
    binding =>
      binding.status === 'active' &&
      binding.channelType === channelType &&
      binding.managerSessionId === managerSessionId,
  );
}

function resolveManagerChannelAccountId(
  channelType: ConfigurableChannelType,
  managerSessionId: string | null,
): string | null {
  if (!managerSessionId) return null;
  return (
    appController.gateway.bindingsConfig.managerBots.find(
      binding =>
        binding.status === 'active' &&
        binding.channelType === channelType &&
        binding.managerSessionId === managerSessionId,
    )?.accountId ?? managerSessionId
  );
}

function readStringProperty(value: unknown, key: string): string | null {
  if (!value || typeof value !== 'object') return null;
  const property = (value as Record<string, unknown>)[key];
  return typeof property === 'string' && property.trim() ? property.trim() : null;
}

function resolveSlackPairingBotName({
  channelBotName,
  pairingBotLabel,
  managerBotConfig,
  managerBotDisplayName,
  draftBotName,
}: {
  channelBotName?: string;
  pairingBotLabel?: string;
  managerBotConfig?: unknown;
  managerBotDisplayName?: string;
  draftBotName: string;
}): string {
  return (
    channelBotName?.trim() ||
    pairingBotLabel?.trim() ||
    readStringProperty(managerBotConfig, 'botName') ||
    managerBotDisplayName?.trim() ||
    draftBotName.trim() ||
    DEFAULT_SLACK_BOT_NAME
  );
}

interface ManagerLinkSelectorProps {
  title: string;
  description: string;
  selectedManagerSessionId: string | null;
  onChange: (sessionId: string) => void;
  disabledSessionIds?: ReadonlySet<string>;
  disabled?: boolean;
}

const ManagerLinkSelector = observer(function ManagerLinkSelector({
  title,
  description,
  selectedManagerSessionId,
  onChange,
  disabledSessionIds,
  disabled = false,
}: ManagerLinkSelectorProps) {
  const [open, setOpen] = useState(false);
  const managerSessions = appController.managerSession.managerSessions;
  const isSessionDisabled = (sessionId: string) => disabledSessionIds?.has(sessionId) ?? false;
  const selectedSession = managerSessions.find(
    session => session.id === selectedManagerSessionId && !isSessionDisabled(session.id),
  );
  const selectedLabel = selectedSession
    ? personalizationStore.getSessionRoleName(selectedSession.id) || selectedSession.name
    : t`Select a Manager`;
  const hasSelectableSession = managerSessions.some(session => !isSessionDisabled(session.id));
  const isDisabled = disabled || !hasSelectableSession;

  return (
    <div className='rounded-[12px] border-[0.5px] border-black/[0.08] bg-background-feed-AI-background-v2 px-4 py-3 dark:border-white/[0.06]'>
      <div className='flex flex-col gap-2'>
        <div className='flex flex-col'>
          <div className='text-[14px] font-semibold leading-[150%] text-black-clear-85-v2'>
            {title}
          </div>
          <div className='text-[13px] leading-[150%] text-black-clear-45-v2'>{description}</div>
        </div>
        <div className='my-1 w-full max-w-[242px]'>
          <Popover
            isOpen={open && !isDisabled}
            onOpenChange={nextOpen => !isDisabled && setOpen(nextOpen)}
            placement='bottom-start'
            offset={4}
            triggerScaleOnOpen={false}
          >
            <PopoverTrigger>
              <button
                type='button'
                disabled={isDisabled}
                aria-label={title}
                aria-haspopup='listbox'
                aria-expanded={open && !isDisabled}
                className='flex h-8 w-full items-center justify-between gap-2 rounded-[8px] border border-border-clear-6-4-v2 bg-transparent px-2 text-left text-[14px] leading-[22px] text-black-clear-85-v2 outline-none disabled:opacity-45'
              >
                <span className='flex min-w-0 items-center gap-1.5'>
                  {selectedSession && <ManagerSelectorAvatar sessionId={selectedSession.id} />}
                  <span className='truncate'>{selectedLabel}</span>
                </span>
                <svg
                  width='16'
                  height='16'
                  viewBox='0 0 16 16'
                  fill='none'
                  xmlns='http://www.w3.org/2000/svg'
                  className='shrink-0 text-black-clear-85-v2'
                  aria-hidden='true'
                >
                  <path
                    d='M4.333 6.333 8 10l3.667-3.667'
                    stroke='currentColor'
                    strokeWidth='1.5'
                    strokeLinecap='round'
                    strokeLinejoin='round'
                  />
                </svg>
              </button>
            </PopoverTrigger>
            <MenuPopoverContent className='w-[242px] min-w-[242px]'>
              {managerSessions.map(session => {
                const label = personalizationStore.getSessionRoleName(session.id) || session.name;
                const selected = session.id === selectedSession?.id;
                const sessionDisabled = disabledSessionIds?.has(session.id) ?? false;
                return (
                  <MenuItem
                    key={session.id}
                    icon={<ManagerSelectorAvatar sessionId={session.id} />}
                    label={
                      <span className='flex min-w-0 flex-col text-left'>
                        <span className='truncate'>{label}</span>
                        {sessionDisabled && (
                          <span className='truncate text-[10px] font-normal leading-[14px] text-black-clear-45-v2'>
                            {t`manager has binded to the channel`}
                          </span>
                        )}
                      </span>
                    }
                    labelClassName='min-w-0 flex-1 text-left'
                    className={sessionDisabled ? 'h-auto min-h-[30px]' : undefined}
                    endContent={
                      selected ? <CheckIcon size={14} className='text-black-clear-85-v2' /> : undefined
                    }
                    isSelected={selected}
                    disabled={sessionDisabled}
                    tooltip={sessionDisabled ? t`manager has binded to the channel` : undefined}
                    onClick={() => {
                      if (!selected) onChange(session.id);
                      setOpen(false);
                    }}
                  />
                );
              })}
            </MenuPopoverContent>
          </Popover>
        </div>
      </div>
    </div>
  );
});

function ManagerSelectorAvatar({ sessionId }: { sessionId: string }) {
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
        className='size-4 shrink-0 rounded-full object-cover'
      />
    );
  }

  return (
    <PresetAvatar
      avatar={avatarColor === 'custom' ? DEFAULT_PRESET_AVATAR : avatarColor}
      size={16}
      className='shrink-0 rounded-full object-cover'
    />
  );
}

function normalizeSlackBotNameInput(value: string): string {
  return value
    .replace(/[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/g, '')
    .slice(0, SLACK_BOT_NAME_MAX_LENGTH);
}

function getChannelTokenHeaderCopy(): Record<
  ConfigurableChannelType,
  { title: string; description: string }
> {
  const description = (channelLabel: string) =>
    t`Connect your ${channelLabel} bot to send commands to Verdent from anywhere.`;

  return {
    slack: {
      title: t`Create your Slack bot`,
      description: description(CHANNEL_SETUP_META.slack.label),
    },
    telegram: {
      title: t`Create your Telegram bot`,
      description: description(CHANNEL_SETUP_META.telegram.label),
    },
    feishu: {
      title: t`Create your Feishu bot`,
      description: description(CHANNEL_SETUP_META.feishu.label),
    },
    discord: {
      title: t`Create your Discord bot`,
      description: description(CHANNEL_SETUP_META.discord.label),
    },
    line: {
      title: t`Connect your LINE bot`,
      description: description(CHANNEL_SETUP_META.line.label),
    },
  };
}

export const ChannelSetupPanel = observer(function ChannelSetupPanel({
  channelType,
  managerSessionId,
  onClose,
  className,
}: {
  channelType: ConfigurableChannelType;
  managerSessionId?: string;
  onClose: () => void;
  className?: string;
}) {
  useLingui();
  const { theme } = useTheme();
  const meta = CHANNEL_SETUP_META[channelType];
  const channelLabel = meta.label;
  const channelTokenHeaderCopy = getChannelTokenHeaderCopy();
  const Icon = meta.icon;

  const isSlack = channelType === 'slack';
  const isTelegram = channelType === 'telegram';
  const isFeishu = channelType === 'feishu';
  const isDiscord = channelType === 'discord';
  const isLine = channelType === 'line';
  const gatewayChannelType: ChannelType | null = isLine
    ? null
    : (channelType as Exclude<ConfigurableChannelType, 'line'>);
  const managerSessions = appController.managerSession.managerSessions;
  const linkedManagerSessionIds = new Set(
    appController.gateway.bindingsConfig.conversationBindings
      .filter(binding => binding.status === 'active' && binding.channelType === channelType)
      .map(binding => binding.managerSessionId),
  );
  const disabledLinkedManagerSessionIds = new Set(
    Array.from(linkedManagerSessionIds).filter(sessionId => sessionId !== managerSessionId),
  );
  const linkedManagerSessionKey = Array.from(linkedManagerSessionIds).sort().join('|');
  const resolveDefaultManagerSessionId = (preferredManagerSessionId?: string | null) => {
    const managerSessionIds = new Set(managerSessions.map(session => session.id));
    if (
      preferredManagerSessionId &&
      managerSessionIds.has(preferredManagerSessionId) &&
      !disabledLinkedManagerSessionIds.has(preferredManagerSessionId)
    ) {
      return preferredManagerSessionId;
    }
    const currentSession = appController.managerSession.session;
    const candidateManagerSessionIds = [
      currentSession?.gatewayChannelId ? null : currentSession?.id,
      ...managerSessions.map(session => session.id),
    ];

    return (
      candidateManagerSessionIds.find(
        sessionId =>
          !!sessionId &&
          managerSessionIds.has(sessionId) &&
          !disabledLinkedManagerSessionIds.has(sessionId),
      ) ?? null
    );
  };
  const [slackAppName, setSlackAppName] = useState(getDefaultSlackAppName);
  const [botToken, setBotToken] = useState('');
  const [appToken, setAppToken] = useState('');
  const [feishuAppId, setFeishuAppId] = useState('');
  const [feishuAppSecret, setFeishuAppSecret] = useState('');
  const [lineChannelAccessToken, setLineChannelAccessToken] = useState('');
  const [lineChannelSecret, setLineChannelSecret] = useState('');
  const [lineBotConnection, setLineBotConnection] = useState<LineBotConnection | null>(null);
  const [feishuSetupMode, setFeishuSetupMode] = useState<FeishuSetupMode>('scan');
  const [pairingCode, setPairingCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lineConnectErrorCode, setLineConnectErrorCode] =
    useState<LineConnectErrorCode | null>(null);
  const [success, setSuccess] = useState(false);
  const [manifestCopied, setManifestCopied] = useState(false);
  const [feishuPostConnectChecking, setFeishuPostConnectChecking] = useState(false);
  const [feishuPostConnectReady, setFeishuPostConnectReady] = useState<boolean | null>(null);
  const [feishuPostConnectMessage, setFeishuPostConnectMessage] = useState<string | null>(null);
  const [_feishuPendingPostConnectSetup, setFeishuPendingPostConnectSetup] = useState(false);
  const [feishuRegistrationUrl, setFeishuRegistrationUrl] = useState<string | null>(null);
  const [feishuRegistrationExpireIn, setFeishuRegistrationExpireIn] = useState<number | null>(null);
  const [feishuRegistrationStatus, setFeishuRegistrationStatus] =
    useState<FeishuRegistrationStatus | null>(null);
  const [previewStepId, setPreviewStepId] = useState<string | null>(null);
  const [selectedManagerSessionId, setSelectedManagerSessionId] = useState<string | null>(
    () => resolveDefaultManagerSessionId(managerSessionId),
  );
  const feishuRegistrationRequestIdRef = useRef<string | null>(null);
  const pairingCompletedRef = useRef(false);
  const lineConnectInProgressRef = useRef(false);
  const selectedManagerSession =
    managerSessions.find(session => session.id === selectedManagerSessionId) ?? null;
  const selectedManagerName = selectedManagerSession
    ? personalizationStore.getSessionRoleName(selectedManagerSession.id) || selectedManagerSession.name
    : undefined;
  const selectedManagerChannelAccountId = resolveManagerChannelAccountId(
    channelType,
    selectedManagerSessionId,
  );
  const selectedManagerBotBinding = selectedManagerSessionId
    ? appController.gateway.bindingsConfig.managerBots.find(
        binding =>
          binding.status === 'active' &&
          binding.channelType === channelType &&
          binding.managerSessionId === selectedManagerSessionId,
      )
    : undefined;
  const linePairingConnection =
    isLine && lineBotConnection?.managerSessionId === selectedManagerSessionId
      ? lineBotConnection
      : null;
  const linePairingBotBinding = linePairingConnection
    ? appController.gateway.bindingsConfig.managerBots.find(
        binding =>
          binding.status === 'active' &&
          binding.channelType === 'line' &&
          binding.managerSessionId === linePairingConnection.managerSessionId &&
          binding.accountId === linePairingConnection.destinationBotUserId,
      )
    : selectedManagerBotBinding;
  const channel = selectedManagerChannelAccountId && gatewayChannelType
    ? appController.gateway.getChannel(gatewayChannelType, selectedManagerChannelAccountId)
    : undefined;
  const selectedManagerHasChannelBinding = hasActiveConversationBinding(
    channelType,
    selectedManagerSessionId,
  );
  const selectedManagerHasBotBinding = hasActiveManagerBotBinding(
    channelType,
    selectedManagerSessionId,
  );
  const selectedManagerIsRouteRepairTarget =
    !!managerSessionId &&
    selectedManagerSessionId === managerSessionId &&
    (selectedManagerHasChannelBinding || selectedManagerHasBotBinding);
  const selectedManagerPendingPairing =
    appController.gateway.pendingPairingChannels
      .filter(
        pendingChannel =>
          pendingChannel.channelType === channelType &&
          pendingChannel.accountId === selectedManagerChannelAccountId,
      )
      .sort((left, right) => right.receivedAt - left.receivedAt)[0] ?? null;
  const selectedManagerPendingPairingCode = selectedManagerPendingPairing?.code ?? null;
  const getSelectedManagerHasChannelBinding = useCallback(
    () => hasActiveConversationBinding(channelType, selectedManagerSessionId),
    [channelType, selectedManagerSessionId],
  );
  const getPhaseForSelectedManager = useCallback((): SetupPhase => {
    if (selectedManagerHasBotBinding && !selectedManagerHasChannelBinding) {
      return 'pairing';
    }
    if (
      channel?.status === 'connected' &&
      channel.needsPairing &&
      !selectedManagerHasChannelBinding
    ) {
      return isFeishu && feishuPostConnectReady !== true ? 'token' : 'pairing';
    }
    return 'token';
  }, [
    channel?.needsPairing,
    channel?.status,
    feishuPostConnectReady,
    isFeishu,
    selectedManagerHasBotBinding,
    selectedManagerHasChannelBinding,
  ]);
  const [phase, setPhase] = useState<SetupPhase>(() => getPhaseForSelectedManager());
  const channelDraftsRef = useRef<Record<ConfigurableChannelType, ChannelSetupDraft>>(
    createChannelSetupDraftMap(),
  );
  const prevChannelTypeRef = useRef<ConfigurableChannelType | null>(null);
  const timersRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) clearTimeout(id);
      timers.clear();
    };
  }, []);
  const showFeishuPostConnectStep = isFeishu && phase === 'token';

  const buildTelemetryExt = useCallback(
    (overrides: IMChannelTelemetryExt = {}): IMChannelTelemetryExt => ({
      channel_type: channelType,
      manager_id: selectedManagerSessionId ?? undefined,
      manager_name: selectedManagerName,
      manager_session_id: selectedManagerSessionId ?? undefined,
      connection_id: selectedManagerBotBinding?.id,
      ...overrides,
    }),
    [
      channelType,
      selectedManagerBotBinding?.id,
      selectedManagerName,
      selectedManagerSessionId,
    ],
  );
  const buildPendingPairingTelemetryExt = useCallback(
    (overrides: IMChannelTelemetryExt = {}): IMChannelTelemetryExt =>
      buildTelemetryExt({
        channel_id: selectedManagerPendingPairing?.target.id,
        channel_name: selectedManagerPendingPairing?.target.displayName,
        chat_type: resolvePairingChatType(selectedManagerPendingPairing?.sessionType),
        ...overrides,
      }),
    [
      buildTelemetryExt,
      selectedManagerPendingPairing?.target.displayName,
      selectedManagerPendingPairing?.target.id,
      selectedManagerPendingPairing?.sessionType,
    ],
  );

  useEffect(() => {
    channelDraftsRef.current[channelType] = {
      slackAppName,
      botToken,
      appToken,
      feishuAppId,
      feishuAppSecret,
      lineChannelAccessToken,
      lineChannelSecret,
      pairingCode,
    };
  }, [
    appToken,
    botToken,
    channelType,
    feishuAppId,
    feishuAppSecret,
    lineChannelAccessToken,
    lineChannelSecret,
    pairingCode,
    slackAppName,
  ]);

  useEffect(() => {
    const nextManagerSessionId = resolveDefaultManagerSessionId(selectedManagerSessionId);
    if (nextManagerSessionId === selectedManagerSessionId) {
      return;
    }
    setSelectedManagerSessionId(nextManagerSessionId);
  }, [channelType, linkedManagerSessionKey, managerSessions.length, selectedManagerSessionId]);

  useEffect(() => {
    if (!managerSessionId) return;
    const nextManagerSessionId = resolveDefaultManagerSessionId(managerSessionId);
    if (nextManagerSessionId === selectedManagerSessionId) return;
    setSelectedManagerSessionId(nextManagerSessionId);
  }, [
    channelType,
    linkedManagerSessionKey,
    managerSessionId,
    managerSessions.length,
    selectedManagerSessionId,
  ]);

  useEffect(() => {
    // Only reset phase/drafts when user switches channel tab, not on gateway status changes.
    if (prevChannelTypeRef.current === channelType) return;
    prevChannelTypeRef.current = channelType;

    const draft = channelDraftsRef.current[channelType];
    setPhase(getPhaseForSelectedManager());
    // 按 channel 保留用户已输入的草稿，切回 tab 时直接恢复。
    setSlackAppName(draft.slackAppName);
    setBotToken(draft.botToken);
    setAppToken(draft.appToken);
    setFeishuAppId(draft.feishuAppId);
    setFeishuAppSecret(draft.feishuAppSecret);
    setLineChannelAccessToken(draft.lineChannelAccessToken);
    setLineChannelSecret(draft.lineChannelSecret);
    setLineBotConnection(null);
    setPairingCode(draft.pairingCode);
    setLoading(false);
    setError(null);
    setSuccess(false);
    setManifestCopied(false);
    setFeishuPostConnectChecking(false);
    setFeishuPostConnectReady(null);
    setFeishuPostConnectMessage(null);
    setFeishuPendingPostConnectSetup(false);
    setFeishuRegistrationUrl(null);
    setFeishuRegistrationExpireIn(null);
    setFeishuRegistrationStatus(null);
    setFeishuSetupMode('scan');
    feishuRegistrationRequestIdRef.current = null;
    pairingCompletedRef.current = false;
    if (gatewayChannelType) {
      appController.gateway.clearChannelError(gatewayChannelType);
    }
  }, [channelType, gatewayChannelType, getPhaseForSelectedManager]);

  useEffect(() => {
    const offQRCode = ipcEvent.on('gateway:feishu-registration-qr-code', (_event, data) => {
      if (data.requestId !== feishuRegistrationRequestIdRef.current) return;
      setFeishuRegistrationUrl(data.url);
      setFeishuRegistrationExpireIn(data.expireIn);
    });
    const offStatus = ipcEvent.on('gateway:feishu-registration-status', (_event, data) => {
      if (data.requestId !== feishuRegistrationRequestIdRef.current) return;
      setFeishuRegistrationStatus(data.status);
    });
    return () => {
      offQRCode();
      offStatus();
    };
  }, []);

  useEffect(() => {
    if (isLine) return;
    if (phase !== 'token' || selectedManagerHasChannelBinding) {
      return;
    }
    if (selectedManagerHasBotBinding) {
      setPhase('pairing');
      return;
    }
    if (
      channel?.status === 'connected' &&
      channel.needsPairing &&
      (!isFeishu || feishuPostConnectReady === true)
    ) {
      setPhase('pairing');
    }
  }, [
    channel?.needsPairing,
    channel?.status,
    feishuPostConnectReady,
    isFeishu,
    isLine,
    phase,
    selectedManagerHasBotBinding,
    selectedManagerHasChannelBinding,
  ]);

  useEffect(() => {
    if (pairingCompletedRef.current) {
      return;
    }
    if (isLine && (phase === 'webhook' || lineConnectInProgressRef.current)) return;
    setPhase(getPhaseForSelectedManager());
    setPairingCode(
      selectedManagerPendingPairingCode
        ? normalizePairingCodeInput(selectedManagerPendingPairingCode)
        : '',
    );
    setError(null);
    setSuccess(false);
  }, [getPhaseForSelectedManager, isLine, selectedManagerPendingPairingCode]);

  const syncFeishuPostConnectStatus = useCallback(
    async ({
      showErrorMessage = false,
    }: {
      showErrorMessage?: boolean;
    } = {}): Promise<boolean> => {
      if (!isFeishu) {
        return true;
      }

      try {
        if (!selectedManagerChannelAccountId) {
          const message = t`Select a manager before connecting Feishu`;
          setFeishuPostConnectReady(false);
          setFeishuPostConnectMessage(message);
          if (showErrorMessage) {
            setError(message);
          }
          return false;
        }
        const check = await ipcService.gateway.checkFeishuPostConnectReady(
          selectedManagerChannelAccountId,
        );
        setFeishuPostConnectReady(check.ready);
        setFeishuPostConnectMessage(check.message);
        if (!check.ready && showErrorMessage) {
          setError(check.message);
        }
        return check.ready;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setFeishuPostConnectReady(false);
        setFeishuPostConnectMessage(message);
        if (showErrorMessage) {
          setError(message);
        }
        return false;
      }
    },
    [isFeishu, selectedManagerChannelAccountId],
  );

  const slackBotTokenValid = botToken.trim().startsWith('xoxb-');
  const slackAppTokenValid = appToken.trim().startsWith('xapp-');
  const hasSelectedManagerChannel = !!selectedManagerSessionId && !!selectedManagerChannelAccountId;
  const selectedManagerCannotCreateChannel =
    selectedManagerHasChannelBinding && !selectedManagerIsRouteRepairTarget;
  const duplicateManagerChannelError = selectedManagerCannotCreateChannel
    ? t`manager has binded to the channel`
    : null;
  const normalizedFeishuAppId = feishuAppId.trim();
  const canSubmitToken =
    hasSelectedManagerChannel &&
    !selectedManagerCannotCreateChannel &&
    (isSlack
      ? slackBotTokenValid && slackAppTokenValid
      : isTelegram
        ? !!botToken.trim()
        : isFeishu
          ? true
          : isDiscord
            ? !!botToken.trim()
            : isLine
              ? !!lineChannelAccessToken.trim() && !!lineChannelSecret.trim()
            : false);
  const canSubmitPairing =
    (isLine ? pairingCode.trim().length === 8 : pairingCode.trim().length > 0) &&
    !selectedManagerHasChannelBinding;
  const shouldHideFeishuDuplicateError =
    showFeishuPostConnectStep && !!error && error === feishuPostConnectMessage;
  const tokenPhaseError = duplicateManagerChannelError ?? error ?? channel?.lastError ?? null;
  const feishuTokenPhaseError = shouldHideFeishuDuplicateError
    ? (channel?.lastError ?? null)
    : tokenPhaseError;
  const lineConnectErrorCopy = lineConnectErrorCode
    ? getLineConnectErrorCopy(lineConnectErrorCode)
    : null;
  const showTokenConnectButton = !isFeishu;
  const slackManifestJson = useMemo(() => getSlackManifestJson(slackAppName), [slackAppName]);
  const slackPairingBotName = resolveSlackPairingBotName({
    channelBotName: channel?.botName,
    pairingBotLabel: channel?.pairingBotLink?.label,
    managerBotConfig: selectedManagerBotBinding?.config,
    managerBotDisplayName: selectedManagerBotBinding?.displayName,
    draftBotName: slackAppName,
  });
  const discordInviteUrl = isDiscord ? getDiscordInviteUrlFromToken(botToken) : null;
  const startFeishuQRCodeRegistration = useCallback(async () => {
    if (
      !isFeishu ||
      !hasSelectedManagerChannel ||
      selectedManagerCannotCreateChannel ||
      (selectedManagerHasBotBinding && !selectedManagerIsRouteRepairTarget) ||
      !selectedManagerSessionId ||
      !selectedManagerChannelAccountId ||
      feishuRegistrationRequestIdRef.current ||
      (feishuSetupMode === 'existing' && !isLikelyFeishuAppId(normalizedFeishuAppId))
    ) {
      return;
    }
    const requestId = createFeishuRegistrationRequestId();
    feishuRegistrationRequestIdRef.current = requestId;
    setLoading(true);
    setError(null);
    setFeishuPostConnectChecking(false);
    setFeishuPostConnectReady(null);
    setFeishuPostConnectMessage(null);
    setFeishuRegistrationUrl(null);
    setFeishuRegistrationExpireIn(null);
    setFeishuRegistrationStatus(null);
    try {
      await ipcService.gateway.registerFeishuApp(
        requestId,
        selectedManagerChannelAccountId,
        selectedManagerSessionId,
        DEFAULT_FEISHU_BOT_NAME,
        feishuSetupMode === 'existing' ? normalizedFeishuAppId : undefined,
      );
      setFeishuPendingPostConnectSetup(false);
      await appController.gateway.refresh();
      if (getSelectedManagerHasChannelBinding()) {
        onClose();
        return;
      }
      setPhase('pairing');
    } catch (err) {
      if (feishuRegistrationRequestIdRef.current === requestId) {
        feishuRegistrationRequestIdRef.current = null;
      }
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
      setFeishuPostConnectChecking(false);
    }
  }, [
    feishuSetupMode,
    getSelectedManagerHasChannelBinding,
    hasSelectedManagerChannel,
    isFeishu,
    normalizedFeishuAppId,
    selectedManagerCannotCreateChannel,
    selectedManagerChannelAccountId,
    selectedManagerHasBotBinding,
    selectedManagerIsRouteRepairTarget,
    selectedManagerSessionId,
  ]);
  const renderStepLogo = (stepId: string) => (
    <button
      type='button'
      className='ml-2 inline-flex h-[18px] w-[18px] align-middle flex-none items-center justify-center overflow-hidden rounded-[4px] bg-transparent transition-opacity hover:opacity-80'
      onClick={() => setPreviewStepId(stepId)}
      aria-label={t`Preview step image`}
    >
      <ImageIcon size={14} className='text-black-clear-55-v2' aria-hidden='true' />
    </button>
  );

  const handleConnect = async () => {
    if (
      !canSubmitToken ||
      selectedManagerCannotCreateChannel ||
      !selectedManagerSessionId ||
      !selectedManagerChannelAccountId
    )
      return;
    logIMChannelClick('connect_submit', buildTelemetryExt());
    setLoading(true);
    setError(null);
    setLineConnectErrorCode(null);
    setFeishuPostConnectChecking(false);

    if (isLine) {
      lineConnectInProgressRef.current = true;
      let connection = linePairingConnection;
      try {
        if (!connection) {
          connection = await ipcService.gateway.connectLineManagerBot(
            selectedManagerSessionId,
            lineChannelAccessToken,
            lineChannelSecret,
          );
          setLineBotConnection(connection);
        }
        await appController.gateway.refresh();
        setPairingCode('');
        setPhase('webhook');
      } catch (err) {
        if (connection) {
          setError(err instanceof Error ? err.message : String(err));
        } else {
          setLineConnectErrorCode(resolveLineConnectErrorCode(err));
        }
      } finally {
        lineConnectInProgressRef.current = false;
        setLoading(false);
      }
      return;
    }

    if (!gatewayChannelType) {
      setLoading(false);
      return;
    }

    let finalCode = '';
    if (isSlack) {
      finalCode = JSON.stringify({ botToken: botToken.trim(), appToken: appToken.trim() });
    } else if (isTelegram) {
      finalCode = botToken.trim();
    } else if (isFeishu && feishuSetupMode === 'existing') {
      finalCode = JSON.stringify({ appId: feishuAppId.trim(), appSecret: feishuAppSecret.trim() });
    } else if (isDiscord) {
      finalCode = botToken.trim();
    }

    try {
      if (isFeishu) {
        await ipcService.gateway.pair(
          gatewayChannelType,
          finalCode,
          selectedManagerChannelAccountId,
          selectedManagerSessionId,
        );
        setFeishuPendingPostConnectSetup(true);
        setFeishuPostConnectChecking(true);
        const ready = await syncFeishuPostConnectStatus({ showErrorMessage: true });
        if (!ready) {
          return;
        }
        await appController.gateway.refresh();
        setFeishuPendingPostConnectSetup(false);
        if (getSelectedManagerHasChannelBinding()) {
          onClose();
          return;
        }
        setPhase('pairing');
        return;
      }
      await ipcService.gateway.pair(
        gatewayChannelType,
        finalCode,
        selectedManagerChannelAccountId,
        selectedManagerSessionId,
      );
      await appController.gateway.refresh();
      if (getSelectedManagerHasChannelBinding()) {
        onClose();
        return;
      }
      setPhase('pairing');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
      setFeishuPostConnectChecking(false);
    }
  };

  const handleVerifyPairing = async () => {
    if (!canSubmitPairing || selectedManagerHasChannelBinding) return;
    logIMChannelClick(
      'connect_submit',
      buildPendingPairingTelemetryExt(),
    );
    pairingCompletedRef.current = false;
    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      const result = await ipcService.gateway.approvePairingCode(pairingCode.trim(), {
        sessionName: isSlack ? slackPairingBotName : channel?.botName || meta.label,
        managerSessionId: selectedManagerSessionId ?? undefined,
      });
      if (!result) {
        setError(t`Invalid or expired pairing code. Please try again.`);
        return;
      }
      pairingCompletedRef.current = true;
      const approvedPendingPairing =
        selectedManagerPendingPairing?.channelType === result.channelType
          ? selectedManagerPendingPairing
          : appController.gateway.pendingPairingChannels.find(
              pendingChannel =>
                pendingChannel.channelType === result.channelType &&
                (pendingChannel.sender.id === result.senderId ||
                  pendingChannel.target.id === result.senderId),
            );
      if (approvedPendingPairing) {
        appController.gateway.markPendingPairingApproved(approvedPendingPairing.id);
      }

      // Close the setup panel immediately so the user does not see a flash
      // of the configuration page while we wait for the session to appear.
      appController.closeManagerChannelSetup();

      // Refresh + navigate in background; the panel is already gone.
      const pairingOpenId = resolvePairingOpenId(result, approvedPendingPairing);
      await appController.gateway.refresh();
      const opened = await appController.managerSession.waitAndOpenGatewayChannelByPairingId(
        result.channelType,
        pairingOpenId,
        {
          sessionId: result.sessionId,
          requireSession: true,
          accountId: result.accountId || approvedPendingPairing?.accountId,
        },
      );
      appController.gateway.completePendingPairing(result.channelType, pairingOpenId);
      if (!opened) {
        toastController.success({ title: `${meta.label} ${t`Paired`}` });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleFinishLineWebhook = () => {
    if (!isLine || !lineBotConnection || loading) return;
    setError(null);
    setPairingCode('');
    setPhase('pairing');
  };

  const handleBackToTokenPhase = async () => {
    if (loading || success) return;
    logIMChannelClick('connect_cancel', buildPendingPairingTelemetryExt());
    if (isLine) {
      setLineBotConnection(null);
      setPairingCode('');
      setError(null);
      setPhase('token');
      return;
    }
    if (!gatewayChannelType) return;
    setLoading(true);
    setError(null);
    setSuccess(false);
    appController.gateway.resetChannelState(gatewayChannelType);
    appController.gateway.clearPendingPairingsByChannel(channelType);
    try {
      // Scope removal to the current manager's bot binding to avoid
      // nuking other managers' bindings for the same channelType.
      const currentBotBinding = selectedManagerSessionId
        ? appController.gateway.bindingsConfig.managerBots.find(
            binding =>
              binding.status === 'active' &&
              binding.channelType === channelType &&
              binding.managerSessionId === selectedManagerSessionId,
          )
        : null;
      if (currentBotBinding) {
        await appController.gateway.disconnectManagerBot(currentBotBinding.id);
      }
      appController.gateway.clearChannelError(gatewayChannelType);
      await appController.gateway.refresh();
      setPairingCode('');
      setFeishuPostConnectChecking(false);
      setFeishuPostConnectReady(null);
      setFeishuPostConnectMessage(null);
      setFeishuPendingPostConnectSetup(false);
      setFeishuRegistrationUrl(null);
      setFeishuRegistrationExpireIn(null);
      setFeishuRegistrationStatus(null);
      feishuRegistrationRequestIdRef.current = null;
      setPhase('token');
    } catch (err) {
      await appController.gateway.refresh();
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const renderManagerSelector = () => (
    <ManagerLinkSelector
      title={t({ message: 'Select a Manager', context: 'IM setup heading' })}
      description={t`Choose the Manager you want to control from ${channelLabel}.`}
      selectedManagerSessionId={selectedManagerSessionId}
      onChange={sessionId => {
        const nextSession = managerSessions.find(session => session.id === sessionId);
        logIMChannelClick(
          'select_manager',
          buildTelemetryExt({
            manager_id: sessionId,
            manager_name: nextSession
              ? personalizationStore.getSessionRoleName(nextSession.id) || nextSession.name
              : undefined,
            manager_session_id: sessionId,
          }),
        );
        setSelectedManagerSessionId(sessionId);
      }}
      disabledSessionIds={disabledLinkedManagerSessionIds}
      disabled={loading || success}
    />
  );

  const handleCancelSetup = () => {
    logIMChannelClick('connect_cancel', buildTelemetryExt());
    onClose();
  };

  const renderLinkedManagerCard = () => {
    const selectedManagerLabel = selectedManagerSession
      ? personalizationStore.getSessionRoleName(selectedManagerSession.id) || selectedManagerSession.name
      : t`Select a Manager`;
    const linkedManagerTitle = isLine ? t`Linked Manager:` : t`Manager Linked:`;
    const linkedManagerDescription = isLine
      ? t`Messages sent from LINE will be handled by this Manager.`
      : t`Linking a Manager will sync all of their information`;

    return (
      <div className='rounded-[12px] border-[0.5px] border-black/[0.08] bg-background-feed-AI-background-v2 px-5 py-4 dark:border-white/[0.06]'>
        <div className='flex flex-col items-start gap-1'>
          <div className='flex w-full items-start gap-1.5'>
            <p className='text-[14px] font-semibold leading-[150%] text-black-clear-65-v2'>
              {linkedManagerTitle}
            </p>
            <div className='flex min-w-0 items-center gap-1'>
              {selectedManagerSession && <ManagerSelectorAvatar sessionId={selectedManagerSession.id} />}
              <p className='min-w-0 truncate text-[14px] font-semibold leading-[150%] text-black-clear-85-v2'>
                {selectedManagerLabel}
              </p>
            </div>
          </div>
          <p className='text-[13px] leading-[150%] text-black-clear-45-v2'>
            {linkedManagerDescription}
          </p>
        </div>
      </div>
    );
  };

  const renderSlackTokenPhase = () => (
    <div className='mx-auto flex w-full max-w-[752px] flex-col gap-3'>
      <div className='mb-5 flex flex-col items-center gap-3 text-center'>
        <Icon className='h-10 w-10 flex-none' />
        <div className='flex min-w-0 flex-col items-center gap-1'>
          <h3 className='text-[16px] font-semibold leading-[150%] text-black-clear-85-v2'>
            {t`Create your Slack bot`}
          </h3>
          <p className='text-[13px] leading-[150%] text-black-clear-45-v2'>
            {t`Follow these steps in Slack. It takes about 30 seconds.`}
          </p>
        </div>
      </div>

      {renderManagerSelector()}

      <div className='rounded-[12px] border-[0.5px] border-black/[0.08] bg-background-feed-AI-background-v2 px-5 py-[22px] dark:border-white/[0.06]'>
        <div className='flex flex-col items-end gap-6'>
          <div className='w-full max-w-[712px] flex flex-col gap-4'>
            <div className='relative flex items-start gap-4'>
              <span className={SLACK_STEP_CONNECTOR_CLASS} />
              <span className={SLACK_STEP_DOT_CLASS}>1</span>
              <div className='flex flex-col gap-2 flex-1 min-w-0'>
                <p className='text-[14px] leading-[150%] text-black-clear-85-v2'>
                  {t`Visit`}{' '}
                  <button
                    type='button'
                    className='text-status-info-info-v2 hover:underline cursor-pointer'
                    onClick={() => ipcService.file.openExternal('https://api.slack.com/apps')}
                  >
                    api.slack.com/apps
                  </button>
                  {t`, click Create New App - From an app manifest.`}
                  {renderStepLogo('slack-step-1')}
                </p>
                <GuideOpenButton
                  label={t`Open api.slack.com/apps`}
                  color='#9A3F9D'
                  onPress={() => ipcService.file.openExternal('https://api.slack.com/apps')}
                />
              </div>
            </div>

            <div className='relative flex items-start gap-4'>
              <span className={SLACK_STEP_CONNECTOR_CLASS} />
              <span className={SLACK_STEP_DOT_CLASS}>2</span>
              <div className='flex flex-col gap-2 flex-1 min-w-0'>
                <div className='text-[14px] leading-[150%] text-black-clear-85-v2'>
                  {t`Set your bot name`}
                </div>
                <div className='w-full'>
                  <Input
                    size={32}
                    placeholder={DEFAULT_SLACK_BOT_NAME}
                    value={slackAppName}
                    onValueChange={value => setSlackAppName(normalizeSlackBotNameInput(value))}
                    isDisabled={loading}
                    maxLength={SLACK_BOT_NAME_MAX_LENGTH}
                    endContent={
                      <span className='text-[11px] text-black-clear-35-v2 whitespace-nowrap'>
                        {slackAppName.length}/{SLACK_BOT_NAME_MAX_LENGTH}
                      </span>
                    }
                  />
                </div>
                <div className='text-[14px] leading-[150%] text-black-clear-85-v2'>
                  <p>
                    <Trans>
                      Select your workspace, switch to JSON tab, paste the manifest below, then
                      click Next and Create.
                    </Trans>
                    {renderStepLogo('slack-step-2')}
                  </p>
                </div>
                <div className='relative self-stretch h-[107px] rounded-[4px] bg-black-clear-4-v2 p-2'>
                  <GuideCopyButton
                    copied={manifestCopied}
                    className='absolute top-1 right-1'
                    onPress={() => {
                      logIMChannelClick('copy_link', buildTelemetryExt());
                      navigator.clipboard.writeText(slackManifestJson).then(() => {
                        setManifestCopied(true);
                        const id = window.setTimeout(() => {
                          timersRef.current.delete(id);
                          setManifestCopied(false);
                        }, 2000);
                        timersRef.current.add(id);
                      });
                    }}
                  />
                  <div className='h-full overflow-auto'>
                    <pre className='min-w-0 pr-10 text-[13px] leading-[150%] font-mono text-black-clear-85-v2 whitespace-pre-wrap'>
                      {slackManifestJson}
                    </pre>
                  </div>
                </div>
              </div>
            </div>

            <div className='relative flex items-start gap-4'>
              <span className={SLACK_STEP_CONNECTOR_CLASS} />
              <span className={SLACK_STEP_DOT_CLASS}>3</span>
              <div className='flex-1 min-w-0 flex flex-col gap-2'>
                <div className='text-[14px] leading-[150%] text-black-clear-85-v2'>
                  <p>
                    {t`Go to Basic Information, generate App-Level Token with scope`}
                    <code className={CHANNEL_INLINE_CODE_CLASS}>connections:write</code>
                    {t`, then paste the token below.`}
                    <code className={CHANNEL_INLINE_CODE_CLASS}>
                      xapp-...
                    </code>
                    {renderStepLogo('slack-step-4')}
                  </p>
                </div>
                <Input
                  size={32}
                  placeholder='xapp-...'
                  value={appToken}
                  onValueChange={setAppToken}
                  isDisabled={loading}
                />
                {appToken.trim() && !slackAppTokenValid && (
                  <p className='text-[13px] leading-[150%] text-status-error-error-v2'>
                    {t`App-Level Token should start with xapp-`}
                  </p>
                )}
              </div>
            </div>

            <div className='relative flex items-start gap-4'>
              <span className={SLACK_STEP_CONNECTOR_CLASS} />
              <span className={SLACK_STEP_DOT_CLASS}>4</span>
              <div className='flex-1 min-w-0 flex flex-col gap-2'>
                <div className='text-[14px] leading-[150%] text-black-clear-85-v2'>
                  <p>
                    <Trans>
                      In sidebar, go to Install App - Install to Workspace - Authorize, then copy
                      the Bot User OAuth Token.
                    </Trans>
                    <code className={CHANNEL_INLINE_CODE_CLASS}>
                      xoxb-...
                    </code>
                    {renderStepLogo('slack-step-3')}
                  </p>
                </div>
                <Input
                  size={32}
                  placeholder='xoxb-...'
                  value={botToken}
                  onValueChange={setBotToken}
                  isDisabled={loading}
                />
                {botToken.trim() && !slackBotTokenValid && (
                  <p className='text-[13px] leading-[150%] text-status-error-error-v2'>
                    {t`Bot Token should start with xoxb-`}
                  </p>
                )}
              </div>
            </div>

            <div className='flex items-start gap-4'>
              <span className={SLACK_STEP_DOT_CLASS}>5</span>
              <div className='flex-1 min-w-0'>
                <div className='text-[14px] leading-[150%] text-black-clear-85-v2'>
                  <p>
                    <Trans>
                      After connecting, click the link in the next step to open the bot in Slack and
                      send any message. The bot will reply with a pairing code.
                    </Trans>
                  </p>
                </div>
              </div>
            </div>
          </div>

          {tokenPhaseError && (
            <div
              className={`w-full max-w-[712px] ${GUIDE_STEP_CONTENT_OFFSET_CLASS} flex flex-col gap-1 text-[14px] leading-[150%] text-status-error-error-v2`}
            >
              <div>{tokenPhaseError}</div>
            </div>
          )}

          <div className='flex items-center justify-end gap-2'>
            <Button
              variant='secondary'
              size='md'
              onPress={handleCancelSetup}
              isDisabled={loading}
            >
              {t`Cancel`}
            </Button>
            <Button
              variant='primary'
              size='md'
              onPress={handleConnect}
              isLoading={loading}
              spinner={
                <LoadingLottie theme={theme === 'dark' ? 'light' : 'dark'} className='w-4 h-4' />
              }
              isDisabled={!canSubmitToken}
            >
              {t`Connect`}
            </Button>
          </div>

          {previewStepId && SLACK_STEP_IMAGES[previewStepId] && (
            <ImagePreviewModal
              isOpen
              onClose={() => setPreviewStepId(null)}
              images={[
                {
                  id: previewStepId,
                  name: previewStepId,
                  objectUrl: SLACK_STEP_IMAGES[previewStepId],
                },
              ]}
              initialImageId={previewStepId}
            />
          )}
        </div>
      </div>
    </div>
  );

  const renderTelegramFeishuTokenPhase = () => {
    const header = channelTokenHeaderCopy[channelType];
    return (
      <div className='mx-auto flex w-full max-w-[752px] flex-col gap-8'>
        <div className='flex flex-col items-center gap-3 text-center'>
          <Icon className='h-10 w-10 flex-none' />
          <div className='flex min-w-0 flex-col items-center gap-1'>
            <h3 className='text-[16px] font-semibold leading-[150%] text-black-clear-85-v2'>
              {header.title}
            </h3>
            <p className='text-[13px] leading-[150%] text-black-clear-45-v2'>
              {header.description}
            </p>
          </div>
        </div>

        <div className='flex flex-col gap-3'>
          {renderManagerSelector()}

          <div
            className={`rounded-[12px] border-[0.5px] border-black/[0.08] bg-background-feed-AI-background-v2 px-5 dark:border-white/[0.06] ${
              isFeishu ? 'py-4' : 'py-[22px]'
            }`}
          >
            <div className={`flex flex-col items-end ${isFeishu ? 'gap-5' : 'gap-6'}`}>
            <div className='w-full max-w-[712px] flex flex-col gap-4'>
              {isTelegram ? (
                <TelegramSetupGuide
                  idPrefix='telegram-setup-channel-'
                  tokenInput={
                    <Input
                      size={32}
                      placeholder='123456:ABC-DEF1234...'
                      value={botToken}
                      onValueChange={setBotToken}
                      isDisabled={loading}
                    />
                  }
                />
              ) : isFeishu ? (
                <FeishuSetupGuide
                  appIdInput={
                    feishuSetupMode === 'existing' ? (
                      <Input
                        size={32}
                        placeholder='cli_xxx...'
                        value={feishuAppId}
                        onValueChange={value => {
                          setFeishuAppId(value);
                          feishuRegistrationRequestIdRef.current = null;
                          setFeishuRegistrationUrl(null);
                          setFeishuRegistrationExpireIn(null);
                          setFeishuRegistrationStatus(null);
                          setError(null);
                        }}
                        isDisabled={loading}
                      />
                    ) : undefined
                  }
                  existingBotMode={feishuSetupMode === 'existing'}
                  includePostConnectSteps
                  isGeneratingQRCode={loading}
                  onGenerateQRCode={startFeishuQRCodeRegistration}
                  onRefreshQRCode={() => {
                    feishuRegistrationRequestIdRef.current = null;
                    setFeishuRegistrationUrl(null);
                    setFeishuRegistrationExpireIn(null);
                    setFeishuRegistrationStatus(null);
                    setError(null);
                    void startFeishuQRCodeRegistration();
                  }}
                  registrationUrl={feishuRegistrationUrl}
                  registrationExpireIn={feishuRegistrationExpireIn}
                  registrationStatus={feishuRegistrationStatus}
                  waitingForAppId={
                    feishuSetupMode === 'existing' && !isLikelyFeishuAppId(normalizedFeishuAppId)
                  }
                  idPrefix='feishu-setup-channel-'
                />
              ) : isDiscord ? (
                <DiscordSetupGuide
                  botTokenValue={botToken}
                  tokenInput={
                    <Input
                      size={32}
                      placeholder={t`Bot Token`}
                      value={botToken}
                      onValueChange={setBotToken}
                      isDisabled={loading}
                      type='password'
                    />
                  }
                />
              ) : isLine ? (
                <LineSetupGuide
                  channelAccessToken={lineChannelAccessToken}
                  channelSecret={lineChannelSecret}
                  disabled={loading}
                  onChannelAccessTokenChange={setLineChannelAccessToken}
                  onChannelSecretChange={setLineChannelSecret}
                />
              ) : (
                meta.guide
              )}
              {showFeishuPostConnectStep && feishuPostConnectMessage && (
                <div
                  className={`${GUIDE_STEP_CONTENT_OFFSET_CLASS} text-[14px] leading-[150%] ${
                    feishuPostConnectReady
                      ? 'text-status-success-success-v2'
                      : 'text-status-warning-warning-v2'
                  }`}
                >
                  {feishuPostConnectMessage}
                </div>
              )}
            </div>

            {lineConnectErrorCopy ? (
              <div
                className={`w-full max-w-[712px] ${GUIDE_STEP_CONTENT_OFFSET_CLASS} flex flex-col gap-1 text-[14px] leading-[150%] text-status-error-error-v2`}
              >
                <div className='font-semibold'>{lineConnectErrorCopy.title}</div>
                <div>{lineConnectErrorCopy.description}</div>
              </div>
            ) : feishuTokenPhaseError ? (
              <div
                className={`w-full max-w-[712px] ${GUIDE_STEP_CONTENT_OFFSET_CLASS} flex flex-col gap-1 text-[14px] leading-[150%] text-status-error-error-v2`}
              >
                <div>{feishuTokenPhaseError}</div>
              </div>
            ) : null}

            {isFeishu ? (
              <div className='flex items-center justify-end'>
                <Button
                  variant='secondary'
                  size='md'
                  onPress={handleCancelSetup}
                >
                  {t`Cancel`}
                </Button>
              </div>
            ) : (
              <div className='flex items-center justify-end gap-2'>
                <Button
                  variant='secondary'
                  size='md'
                  onPress={handleCancelSetup}
                  isDisabled={showTokenConnectButton && loading}
                >
                  {t`Cancel`}
                </Button>
                <Button
                  variant='primary'
                  size='md'
                  onPress={handleConnect}
                  isLoading={loading}
                  spinner={
                    <LoadingLottie
                      theme={theme === 'dark' ? 'light' : 'dark'}
                      className='w-4 h-4'
                    />
                  }
                  isDisabled={!canSubmitToken}
                >
                  {feishuPostConnectChecking ? t`Checking` : t`Connect`}
                </Button>
              </div>
            )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderLineWebhookPhase = () => (
    <div className='mx-auto flex w-full max-w-[752px] flex-col gap-3'>
      <div className='mb-5 flex flex-col items-center gap-3 text-center'>
        <Icon className='h-10 w-10 flex-none' />
        <div className='flex flex-col items-center gap-1'>
          <h3 className='text-[16px] font-semibold leading-[150%] text-black-clear-85-v2'>
            <Trans>Enable LINE webhooks</Trans>
          </h3>
          <p className='text-[13px] leading-[150%] text-black-clear-45-v2'>
            <Trans>
              Verdent configured and verified the endpoint. Enable webhooks, redelivery, and group
              chat invitations in LINE Console to continue.
            </Trans>
          </p>
        </div>
      </div>

      {renderLinkedManagerCard()}
      <LineWebhookActivationGuide
        error={error}
        loading={loading}
        onBack={handleBackToTokenPhase}
        onDone={handleFinishLineWebhook}
        theme={theme}
      />
    </div>
  );

  const renderPairingPhase = () => (
    <div className='mx-auto flex w-full max-w-[752px] flex-col gap-3'>
      <div className='mb-5 flex flex-col items-center gap-3 text-center'>
        <Icon className='h-10 w-10 flex-none' />
        <div className='flex flex-col items-center gap-1'>
          <h3 className='text-[16px] font-semibold leading-[150%] text-black-clear-85-v2'>
            {channelTokenHeaderCopy[channelType].title}
          </h3>
          <p className='text-[13px] leading-[150%] text-black-clear-45-v2'>
            {channelTokenHeaderCopy[channelType].description}
          </p>
        </div>
      </div>

      {renderLinkedManagerCard()}

      <div className='rounded-[12px] border-[0.5px] border-black/[0.08] bg-background-feed-AI-background-v2 px-5 py-[22px] dark:border-white/[0.06]'>
        <div className='flex flex-col items-end gap-6'>
          <div className='w-full max-w-[712px] flex flex-col gap-4'>
            <div className='flex flex-col gap-2'>
              {!isLine ? (
                <div className='flex flex-col gap-2 text-[14px] leading-[150%] text-black-clear-85-v2'>
                  {isSlack ? (
                  <p>
                    {channel?.pairingBotLink ? (
                      <>
                        {t`Now send any message to the bot in`}{' '}
                        <GatewayPairingBotLink
                          channelType={gatewayChannelType!}
                          pairingBotLink={channel.pairingBotLink}
                          variant='inline'
                        />
                        {t`. The bot will reply with a pairing code for user verification.`}
                      </>
                    ) : (
                      <>
                        {t`Open the bot`}{' '}
                        <code className={CHANNEL_INLINE_CODE_CLASS}>
                          {slackPairingBotName}
                        </code>
                        {t`in Slack and send any message.`}{' '}
                        {t`The bot will reply with a pairing code for user verification.`}
                      </>
                    )}
                  </p>
                ) : isDiscord ? (
                  <p>
                    {channel?.pairingBotLink ? (
                      <>
                        {t`Open`}{' '}
                        <GatewayPairingBotLink
                          channelType={gatewayChannelType!}
                          pairingBotLink={channel.pairingBotLink}
                          variant='inline'
                        />
                        {t`. For server/channel pairing, mention the bot in the target server channel (for example, @bot hello). For DM pairing, send any direct message to the bot.`}{' '}
                        {t`The bot will reply with a pairing code for user verification.`}
                      </>
                    ) : (
                      <>
                        {t`For Discord server/channel pairing, mention the bot in the target server channel (for example, @bot hello). For DM pairing, send any direct message to the bot.`}{' '}
                        {t`The bot will reply with a pairing code for user verification.`}
                      </>
                    )}
                  </p>
                ) : (
                  <p>
                    {channel?.pairingBotLink ? (
                      <>
                        {t`Now send any message to the bot in`}{' '}
                        <GatewayPairingBotLink
                          channelType={gatewayChannelType!}
                          pairingBotLink={channel.pairingBotLink}
                          variant='inline'
                        />
                        {t`. The bot will reply with a pairing code for user verification.`}
                      </>
                    ) : (
                      `${t`Now send any message to the bot in`} ${meta.label}. ${t`The bot will reply with a pairing code for user verification.`}`
                    )}
                  </p>
                )}
                {isDiscord ? (
                  <div className='flex flex-col gap-2'>
                    <p>{t`If the bot has not been invited to your server yet, open the invite link below first.`}</p>
                    <GuideOpenButton
                      label={t`Open Discord invite URL`}
                      onPress={() => {
                        if (!discordInviteUrl) return;
                        ipcService.file.openExternal(discordInviteUrl);
                      }}
                      isDisabled={!discordInviteUrl}
                      color='#5865F2'
                    />
                    {!discordInviteUrl ? (
                      <p className='mt-1 text-[14px] leading-[150%] text-black-clear-85-v2'>
                        {t`Go back and paste your Bot Token first to generate the invite link.`}
                      </p>
                    ) : null}
                  </div>
                  ) : null}
                </div>
              ) : null}
              {isLine && (
                <LinePairingQrCode
                  binding={linePairingBotBinding}
                  connection={linePairingConnection}
                />
              )}
              <Input
                size={32}
                id={`channel-setup-${channelType}-pairing-code`}
                placeholder={
                  isLine
                    ? t`Enter the verification code below.`
                    : t`Enter the 8-character code from the bot reply`
                }
                value={pairingCode}
                onValueChange={value => setPairingCode(normalizePairingCodeInput(value))}
                isDisabled={loading || success}
                isInvalid={!!error}
                maxLength={8}
                inputMode='text'
                autoCapitalize='characters'
                autoComplete='one-time-code'
              />
            </div>
          </div>

          {(channel?.lastError || error) && (
            <div
              className={`w-full max-w-[712px] ${GUIDE_STEP_CONTENT_OFFSET_CLASS} flex flex-col gap-1 text-[14px] leading-[150%] text-status-error-error-v2`}
            >
              {channel?.lastError && <div>{channel.lastError}</div>}
              {error && <div>{error}</div>}
            </div>
          )}

          {success && (
            <div className='w-full max-w-[712px] text-[14px] font-medium leading-[150%] text-status-success-success-v2'>
              {t`Paired.`}
            </div>
          )}

          <div className='flex items-center justify-end gap-2'>
            <Button
              variant='secondary'
              size='md'
              onPress={handleBackToTokenPhase}
              isDisabled={loading || success}
            >
              {t`Back`}
            </Button>
            <Button
              variant='primary'
              size='md'
              onPress={handleVerifyPairing}
              isLoading={loading}
              spinner={
                <LoadingLottie theme={theme === 'dark' ? 'light' : 'dark'} className='w-4 h-4' />
              }
              isDisabled={!canSubmitPairing}
            >
              {t`Verify Pairing Code`}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );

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
        <div className='max-w-[752px] w-full mx-auto flex flex-col gap-4'>
          {phase === 'token' && !isSlack
            ? renderTelegramFeishuTokenPhase()
            : phase === 'token' && isSlack
              ? renderSlackTokenPhase()
              : phase === 'webhook' && isLine
                ? renderLineWebhookPhase()
              : renderPairingPhase()}
        </div>
      </div>
    </Motion>
  );
});

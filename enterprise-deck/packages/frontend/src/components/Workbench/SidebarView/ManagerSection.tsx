import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Tooltip } from '@verdent/design';
import {
  ChannelsIcon as ChannelsBroadcastIcon,
  DeleteIcon,
  MoreIcon,
} from '@verdent/design/icons';
import { Button as V2Button, Modal as V2Modal } from '@verdent/design/v2';
import type { GatewayChannelRuntimeState } from '@verdent/shared';
import clsx from 'clsx';
import { LoaderCircle } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { appController } from '@/models/AppController';
import { useProductCapabilities } from '@/contexts/ProductCapabilitiesContext';
import type { PendingPairingChannel } from '@/models/GatewayModel';
import type { ManagerSidebarManagerSessionItem } from '@/models/ManagerSessionModel';
import { personalizationStore } from '@/models/PersonalizationStore';
import { ipcService } from '@/services/IPCService';
import { type GatewayChannelInfo, getGatewayConversationAccountId } from '@/utils/parseGatewayHeader';
import { safeGetStorage, safeSetStorage } from '@/utils/storage';
import type { SessionModel } from '../../../models/SessionModel';
import { appViewModel } from '../../AppViewModel';
import { ChannelTypeIcon } from '../../HomePage/ChannelTypeIcon';
import {
  CHANNEL_SETUP_META,
  type ConfigurableChannelType,
  isConfigurableChannelType,
} from '../../HomePage/channelSetupMeta';
import {
  type IMChannelTelemetryExt,
  logIMChannelClick,
} from '../../HomePage/logIMChannel';
import { type AvatarColor, PresetAvatar } from '../../SettingsPage/PresetAvatar';
import { showArchiveSuccessMessage } from '../../showArchiveSuccessMessage';
import {
  type ConfigureTab,
  ManagerConfigureModal,
  normalizeConfigureTab,
} from '../MainView/views/ManagerConfigureModal';
import { useWorkbenchLayoutTransition } from '../WorkbenchLayoutTransition';
import type { WorkbenchModel } from '../WorkbenchModel';
import { logSidebarClick } from './logSidebar';
import type { DropdownPosition } from './ManagerSessionDropdown';
import { ManagerSessionDropdown } from './ManagerSessionDropdown';
import {
  getVisiblePendingPairingChannels,
  getVisiblePlaceholderGatewayChannels,
} from './managerSidebarGatewayVisibility';
import {
  groupManagerSidebarChannels,
  type ManagerSidebarChannelGroup,
} from './managerSidebarGrouping';
import { useInlineRename } from './useInlineRename';

interface Props {
  model: WorkbenchModel;
}

const PINNED_IM_CHANNELS_STORAGE_KEY = 'verdent:pinned-im-channels';

function DeleteConfirmationModal({
  isOpen,
  onOpenChange,
  title,
  description,
  onCancel,
  onConfirm,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  onCancel?: () => void;
  onConfirm: (close: () => void) => void | Promise<void>;
}) {
  return (
    <V2Modal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      placement='center'
      showCloseButton
      header={title}
      className='w-[480px] max-w-[calc(100vw-32px)]'
      classNames={{
        base: 'border-[0.5px] border-black-clear-10-v2',
        body: 'min-h-0 max-h-none overflow-visible pt-3',
        wrapper: 'items-center justify-center',
      }}
      footerContent={
        <>
          <V2Button
            variant='secondary'
            size={32}
            onPress={() => {
              onCancel?.();
              onOpenChange(false);
            }}
          >
            {t`Cancel`}
          </V2Button>
          <V2Button
            variant='danger'
            size={32}
            onPress={() => onConfirm(() => onOpenChange(false))}
          >
            {t`Delete`}
          </V2Button>
        </>
      }
    >
      <div className='text-[13px] leading-5 text-black-clear-65-v2'>{description}</div>
    </V2Modal>
  );
}

function getGatewayChannelItemKey(channel: GatewayChannelInfo): string {
  return channel.bindingId ? `binding:${channel.bindingId}` : channel.channelId;
}

function getGatewayChannelPinKey(channel: GatewayChannelInfo): string {
  return [channel.channelType, channel.accountId || 'default', channel.conversationId || channel.channelId]
    .map(part => encodeURIComponent(part))
    .join(':');
}

function isGatewayChannelActive({
  channel,
  activeSessionId,
  activeGatewayChannelId,
}: {
  channel: GatewayChannelInfo;
  activeSessionId: string | null;
  activeGatewayChannelId: string | null;
}): boolean {
  if (channel.channelId !== activeGatewayChannelId) return false;
  return !channel.sessionId || channel.sessionId === activeSessionId;
}

const ManagerSessionStatusIcon = observer(function ManagerSessionStatusIcon({
  session,
  unread,
  suppressRunning = false,
}: {
  session: SessionModel;
  unread: boolean;
  suppressRunning?: boolean;
}) {
  const { status } = session;

  if (status === 'running') {
    if (!suppressRunning) {
      return <LoaderCircle className='size-3 shrink-0 animate-spin-slow text-default-500' />;
    }
    if (unread) {
      return <div className='mx-0.5 size-1 shrink-0 rounded-full bg-success-500' />;
    }
    return null;
  }
  if (status === 'pending') {
    return <div className='mx-0.5 size-1 shrink-0 rounded-full bg-warning-500' />;
  }
  if (status === 'error' && unread) {
    return <div className='mx-0.5 size-1 shrink-0 rounded-full bg-danger-500' />;
  }
  if (status === 'completed' && unread) {
    return <div className='mx-0.5 size-1 shrink-0 rounded-full bg-success-500' />;
  }
  return null;
});

function formatCompactTime(date: Date | string | number | null | undefined): string {
  if (!date) return '';
  const now = Date.now();
  const target =
    typeof date === 'number'
      ? date
      : typeof date === 'string'
        ? new Date(date).getTime()
        : date.getTime();
  if (Number.isNaN(target)) return '';
  const diffMs = now - target;
  const minutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (minutes < 1) return t`now`;
  if (minutes < 60) return `${minutes}m`;
  if (hours < 24) return `${hours}h`;
  if (days < 30) return `${days}d`;
  return `${Math.floor(days / 30)}mo`;
}

export const ManagerSection = observer(function ManagerSection({ model }: Props) {
  const runLayoutTransition = useWorkbenchLayoutTransition();
  const managerSession = appController.managerSession;
  const gateway = appController.gateway;
  const managerLinkedIMTypes = useMemo(() => {
    const map = new Map<string, Set<ConfigurableChannelType>>();
    for (const binding of gateway.bindingsConfig.managerBots) {
      if (binding.status !== 'active' || !isConfigurableChannelType(binding.channelType)) continue;
      const types = map.get(binding.managerSessionId) ?? new Set<ConfigurableChannelType>();
      types.add(binding.channelType);
      map.set(binding.managerSessionId, types);
    }
    for (const binding of gateway.bindingsConfig.conversationBindings) {
      if (binding.status !== 'active' || !isConfigurableChannelType(binding.channelType)) continue;
      const types = map.get(binding.managerSessionId) ?? new Set<ConfigurableChannelType>();
      types.add(binding.channelType);
      map.set(binding.managerSessionId, types);
    }
    return map;
  }, [gateway.bindingsConfig]);
  const sessionBackedItems = managerSession.sidebarSessionItems.filter(
    (item): item is ManagerSidebarManagerSessionItem => item.kind === 'manager-session',
  );
  const managerSessionCount = managerSession.sidebarManagerSessionCount;
  const activeRoute = model.activeMainRoute;
  const placeholderGatewayChannels = getVisiblePlaceholderGatewayChannels(
    managerSession.placeholderGatewayChannels,
    activeRoute,
  );
  const pendingChannels = gateway.pendingPairingChannels;
  const visiblePendingChannels = getVisiblePendingPairingChannels(
    pendingChannels,
    (channelType, pairingId) =>
      Boolean(managerSession.findChannelSessionByPairingId(channelType, pairingId)),
  );
  const activeSessionId = activeRoute.kind === 'manager-session' ? activeRoute.id : null;
  const activeGatewayChannelId =
    activeRoute.kind === 'manager-session' ? managerSession.selectedGatewayChannelId : null;
  const activePendingId = activeRoute.kind === 'pending-pairing' ? activeRoute.pendingId : null;
  // 当主区是 channel-setup 时高亮 sidebar 对应项；同时兜底读
  // appController.managerSetupChannelType 以应对 settings 跳来的旧路径
  // (App.tsx consumePendingManagerChannelSetup 只设这个字段、没改 workbench route)。
  const activeSetupChannelType =
    activeRoute.kind === 'channel-setup' && isConfigurableChannelType(activeRoute.channelType)
      ? activeRoute.channelType
      : appController.managerSetupChannelType;
  const [managerSort, setManagerSort] = useState<'updated' | 'created'>('updated');
  const [deleteTargetChannelId, setDeleteTargetChannelId] = useState<string | null>(null);
  const [pinnedIMChannelTimes, setPinnedIMChannelTimes] = useState<Record<string, number>>(() =>
    safeGetStorage<Record<string, number>>(PINNED_IM_CHANNELS_STORAGE_KEY, {}),
  );
  const deleteEntryLoggedRef = useRef(false);

  // Manager 列表排序：按更新时间（默认）或创建时间，pinned 项始终置顶。
  const sortedSessionItems = useMemo(() => {
    if (managerSort !== 'created') return sessionBackedItems;
    const getTime = (value: Date | string | number | null | undefined) =>
      value ? new Date(value).getTime() : 0;
    return [...sessionBackedItems].sort((a, b) => {
      const aPinned = a.session.pinned ? 1 : 0;
      const bPinned = b.session.pinned ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      return getTime(b.session.createdAt) - getTime(a.session.createdAt);
    });
  }, [sessionBackedItems, managerSort]);
  const groupedSidebarItems = groupManagerSidebarChannels(
    sortedSessionItems,
    placeholderGatewayChannels,
  );
  const isIMChannelPinned = (channel: GatewayChannelInfo) =>
    getGatewayChannelPinKey(channel) in pinnedIMChannelTimes;
  const setIMChannelPinned = useCallback((channel: GatewayChannelInfo, pinned: boolean) => {
    const pinKey = getGatewayChannelPinKey(channel);
    setPinnedIMChannelTimes(current => {
      const next = { ...current };
      if (pinned) {
        next[pinKey] = Date.now();
      } else {
        delete next[pinKey];
      }
      safeSetStorage(PINNED_IM_CHANNELS_STORAGE_KEY, next);
      return next;
    });
  }, []);
  const pinnedSidebarItems = [
    ...groupedSidebarItems.groups
      .filter(group => group.manager.session.pinned)
      .map(group => ({
        kind: 'manager' as const,
        key: `manager:${group.manager.session.id}`,
        pinnedAt: group.manager.session.pinnedAt
          ? new Date(group.manager.session.pinnedAt).getTime()
          : 0,
        group,
      })),
    ...groupedSidebarItems.groups.flatMap(group =>
      group.channels
        .filter(isIMChannelPinned)
        .map(channel => ({
          kind: 'im-channel' as const,
          key: `im-channel:${getGatewayChannelItemKey(channel)}`,
          pinnedAt: pinnedIMChannelTimes[getGatewayChannelPinKey(channel)] ?? 0,
          channel,
          session: group.manager.session,
        })),
    ),
    ...groupedSidebarItems.unassignedChannels.filter(isIMChannelPinned).map(channel => ({
      kind: 'im-channel' as const,
      key: `im-channel:${getGatewayChannelItemKey(channel)}`,
      pinnedAt: pinnedIMChannelTimes[getGatewayChannelPinKey(channel)] ?? 0,
      channel,
      session: channel.sessionId
        ? managerSession.workspace?.findSessionById(channel.sessionId)
        : undefined,
    })),
  ].sort((a, b) => b.pinnedAt - a.pinnedAt);

  const activeSetupMeta = activeSetupChannelType ? CHANNEL_SETUP_META[activeSetupChannelType] : null;
  const deleteTargetChannel = deleteTargetChannelId
    ? (managerSession.gatewayChannels.find(channel => getGatewayChannelItemKey(channel) === deleteTargetChannelId) ??
      null)
    : null;
  const deleteTargetWillDeleteBot = deleteTargetChannel
    ? gateway.wouldRemoveGatewayConversationDeleteBot({
        bindingId: deleteTargetChannel.bindingId,
        channelType: deleteTargetChannel.channelType,
        accountId: deleteTargetChannel.accountId,
        conversationId: deleteTargetChannel.conversationId,
        channelId: deleteTargetChannel.channelId,
      })
    : false;
  const deleteTargetTelemetryExt = deleteTargetChannel
    ? getSidebarChannelTelemetryExt(deleteTargetChannel)
    : {};

  useEffect(() => {
    if (!deleteTargetChannelId || !deleteTargetChannel) {
      deleteEntryLoggedRef.current = false;
      return;
    }
    if (deleteEntryLoggedRef.current) return;
    deleteEntryLoggedRef.current = true;
    logIMChannelClick('delete_entry', deleteTargetTelemetryExt);
  }, [deleteTargetChannel, deleteTargetChannelId, deleteTargetTelemetryExt]);

  const handleClickSession = useCallback(
    (sessionId: string) => {
      logSidebarClick({ target: 'manager' });
      managerSession.setManagerManualUnread(sessionId, false);
      runLayoutTransition(() => {
        model.openMain('manager-session', { id: sessionId, channelId: null });
      });
    },
    [managerSession, model, runLayoutTransition],
  );

  const handleClickChannel = useCallback(
    (channel: GatewayChannelInfo) => {
      logSidebarClick({ target: 'manager' });
      if (channel.sessionId) {
        const sessionId = channel.sessionId;
        runLayoutTransition(() => {
          model.openMain('manager-session', {
            id: sessionId,
            channelId: channel.channelId,
          });
        });
        return;
      }
      const manager = managerSession.managerSessions[0];
      if (manager) {
        runLayoutTransition(() => {
          model.openMain('manager-session', { id: manager.id, channelId: channel.channelId });
        });
      } else {
        managerSession.selectGatewayChannel(channel.channelId);
      }
    },
    [managerSession, model, runLayoutTransition],
  );

  const handleChannelSetup = useCallback(
    (channel: GatewayChannelRuntimeState & { type: ConfigurableChannelType }) => {
      managerSession.selectGatewayChannel(null);
      gateway.selectPendingChannel(null);
      model.openMain('channel-setup', { channelType: channel.type });
    },
    [gateway, managerSession, model],
  );

  const handleClickPending = useCallback(
    (channel: PendingPairingChannel) => {
      managerSession.selectGatewayChannel(null);
      // 一次性把 channelType / sender / target 塞进路由 payload，
      // PendingPairingView 兜底跳转时 (verify 成功 / cancel) 不再依赖 GatewayModel 临时字段。
      model.openMain('pending-pairing', {
        pendingId: channel.id,
        channelType: channel.channelType,
        senderId: channel.sender.id,
        targetId: channel.target.id,
      });
    },
    [managerSession, model],
  );

  const handleManagerLinkIM = useCallback(
    (sessionId: string, channelType: ConfigurableChannelType) => {
      logSidebarClick({ target: 'link_im_channel' });
      managerSession.selectGatewayChannel(null);
      model.openMain('channel-setup', { channelType, managerSessionId: sessionId });
    },
    [managerSession, model],
  );

  const handleClickActiveSetup = useCallback(() => {
    if (!activeSetupChannelType) return;
    model.openMain('channel-setup', { channelType: activeSetupChannelType });
  }, [activeSetupChannelType, model]);

  const handleConfirmDeleteChannel = useCallback(async () => {
    const target = deleteTargetChannel;
    if (!target) return;

    try {
      if (target.bindingId) {
        await gateway.removeConversationBindingOrBot(target.bindingId);
      }

      // Always clean up frontend caches and allow-list entry regardless of
      // whether a binding existed.  The binding-path backend already deletes
      // DB messages, but the frontend's in-memory summaries / turns / allow-
      // list are NOT cleared there — skipping this was the cause of the
      // "need to delete twice" bug.
      await managerSession.deleteChannelMessages(target.channelId, target.sessionId);
      const removed = await ipcService.gateway.removeAllowedConversation(
        target.channelType,
        target.conversationId || target.channelId,
      );
      setIMChannelPinned(target, false);
      await gateway.refresh();
      if (!target.bindingId && !removed && target.messageCount === 0) {
        appViewModel.showErrorToast(
          t`Failed to delete channel`,
          new Error('Allowlist entry not found'),
        );
      }
    } catch (error) {
      appViewModel.showErrorToast(t`Failed to delete channel`, error);
    }
  }, [deleteTargetChannel, gateway, managerSession, setIMChannelPinned]);

  const renderManagerItem = (group: ManagerSidebarChannelGroup) => {
    const item = group.manager;
    return (
      <ManagerSessionItem
        session={item.session}
        isActive={activeSessionId === item.session.id && !activeGatewayChannelId}
        isSelected={activeSessionId === item.session.id}
        isViewingChannel={activeSessionId === item.session.id && !!activeGatewayChannelId}
        isLastSession={managerSessionCount <= 1}
        onboardingId='workbench-manager'
        onClick={() => handleClickSession(item.session.id)}
        onLinkIM={channelType => handleManagerLinkIM(item.session.id, channelType)}
        linkedIMTypes={[...(managerLinkedIMTypes.get(item.session.id) ?? [])]}
      />
    );
  };

  const renderIMChannelItem = (channel: GatewayChannelInfo, session?: SessionModel) => (
    <IMChannelItem
      key={getGatewayChannelItemKey(channel)}
      channel={channel}
      session={session}
      isPinned={isIMChannelPinned(channel)}
      isActive={isGatewayChannelActive({
        channel,
        activeSessionId,
        activeGatewayChannelId,
      })}
      onClick={() => handleClickChannel(channel)}
      onTogglePin={() => setIMChannelPinned(channel, !isIMChannelPinned(channel))}
      onDelete={() => setDeleteTargetChannelId(getGatewayChannelItemKey(channel))}
    />
  );

  const renderRegularManagerGroup = (group: ManagerSidebarChannelGroup) => (
    <Fragment key={group.manager.session.id}>
      {!group.manager.session.pinned && renderManagerItem(group)}
      {group.channels
        .filter(channel => !isIMChannelPinned(channel))
        .map(channel => renderIMChannelItem(channel, group.manager.session))}
    </Fragment>
  );

  const hasRegularManagerOrChannelItems =
    groupedSidebarItems.groups.some(
      group =>
        !group.manager.session.pinned ||
        group.channels.some(channel => !isIMChannelPinned(channel)),
    ) ||
    groupedSidebarItems.unassignedChannels.some(channel => !isIMChannelPinned(channel));
  const hasRegularManagerListItems =
    hasRegularManagerOrChannelItems ||
    visiblePendingChannels.length > 0 ||
    Boolean(activeSetupMeta);

  return (
    <div className='flex min-h-0 flex-1 flex-col gap-[6px]'>
      {pinnedSidebarItems.length > 0 && (
        <div className='mb-1 flex shrink-0 flex-col gap-[6px]'>
          <div className='flex h-[28px] items-center px-[6px] text-[14px] leading-[22px] text-black-clear-35-v2'>
            <Trans>Pinned</Trans>
          </div>
          <div className='flex flex-col gap-0.5'>
            {pinnedSidebarItems.map(item =>
              item.kind === 'manager' ? (
                <Fragment key={item.key}>{renderManagerItem(item.group)}</Fragment>
              ) : (
                <Fragment key={item.key}>
                  {renderIMChannelItem(item.channel, item.session)}
                </Fragment>
              ),
            )}
          </div>
        </div>
      )}

      {/* Section header */}
      <div className='group/section flex h-[28px] items-center gap-1 rounded-[8px] pl-[6px] pr-0'>
        <span className='flex-1 min-w-0 truncate text-[14px] leading-[22px] text-black-clear-35-v2'>
          <Trans>Manager List</Trans>
        </span>
      </div>
      {/* Session + IM Channel + Pending pairing + Active channel-setup list */}
      {hasRegularManagerListItems ? (
        <div className='flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto'>
          {groupedSidebarItems.groups.map(renderRegularManagerGroup)}
          {groupedSidebarItems.unassignedChannels
            .filter(channel => !isIMChannelPinned(channel))
            .map(channel => (
            <IMChannelItem
              key={getGatewayChannelItemKey(channel)}
              channel={channel}
              session={
                channel.sessionId
                  ? managerSession.workspace?.findSessionById(channel.sessionId)
                  : undefined
              }
              isPinned={false}
              // 进入 `channel-setup` 路由后，把 sidebar 焦点让给 `ActiveChannelSetupItem`
              // (即下方的「链接 X」项)；否则原 placeholder channel（如 Verdie-dawang）
              // 与「链接 Slack」会同时高亮，造成"焦点没定位到 setup"的视觉错乱。
              // 关闭 setup 后 selectedGatewayChannelId 不变，路由切回 manager-session
              // 时这里自然恢复高亮，不需要单独维护"返回 channel"状态。
              isActive={
                activeRoute.kind !== 'channel-setup' &&
                isGatewayChannelActive({
                  channel,
                  activeSessionId,
                  activeGatewayChannelId,
                })
              }
              onClick={() => handleClickChannel(channel)}
              onTogglePin={() => setIMChannelPinned(channel, true)}
              onDelete={() => setDeleteTargetChannelId(getGatewayChannelItemKey(channel))}
            />
            ))}
          {visiblePendingChannels.map(channel => (
            <PendingPairingItem
              key={channel.id}
              channel={channel}
              isActive={activePendingId === channel.id}
              onClick={() => handleClickPending(channel)}
            />
          ))}
          {activeSetupMeta && activeSetupChannelType && (
            <ActiveChannelSetupItem
              meta={activeSetupMeta}
              channelType={activeSetupChannelType}
              isActive={activeRoute.kind === 'channel-setup'}
              onClick={handleClickActiveSetup}
            />
          )}
        </div>
      ) : pinnedSidebarItems.length === 0 ? (
        <div className='flex h-[30px] items-center rounded-lg p-1.5'>
          <span className='flex-1 min-w-0 truncate text-[13px] leading-5 text-black-clear-45-v2'>
            <Trans>No chats</Trans>
          </span>
        </div>
      ) : null}
      <DeleteConfirmationModal
        isOpen={deleteTargetChannelId !== null}
        onOpenChange={open => !open && setDeleteTargetChannelId(null)}
        title={t`Delete confirmation`}
        description={
          deleteTargetWillDeleteBot
            ? t`Since this is the only remaining conversation, deleting it will also delete the bot.`
            : t`This user will no longer be able to interact with your agent. Any linked conversations will be removed. To reconnect, the user must authorize access again.`
        }
        onCancel={() => logIMChannelClick('delete_cancel', deleteTargetTelemetryExt)}
        onConfirm={async onModalClose => {
          logIMChannelClick('delete_confirm', deleteTargetTelemetryExt);
          await handleConfirmDeleteChannel();
          onModalClose();
        }}
      />
    </div>
  );
});

const ManagerSessionItem = observer(function ManagerSessionItem({
  session,
  isActive,
  isSelected,
  isViewingChannel,
  isLastSession,
  onboardingId,
  onClick,
  onLinkIM,
  linkedIMTypes,
}: {
  session: SessionModel;
  isActive: boolean;
  /** route 指向该 session（含正在查看其下的 IM channel）时为 true，用于抑制未读绿点 */
  isSelected: boolean;
  isViewingChannel: boolean;
  isLastSession: boolean;
  onboardingId?: string;
  onClick: () => void;
  onLinkIM: (channelType: ConfigurableChannelType) => void;
  linkedIMTypes: ConfigurableChannelType[];
}) {
  useLingui();
  const { hostedIntegrationService } = useProductCapabilities();
  const sessionRoleName = personalizationStore.getSessionRoleName(session.id);
  const displayName = personalizationStore.sessionRoleNameMap.has(session.id)
    ? sessionRoleName
    : session.name;
  const sessionAvatar = personalizationStore.getSessionAvatar(session.id);

  useEffect(() => {
    if (
      personalizationStore.getSessionAvatar(session.id) &&
      personalizationStore.sessionRoleNameMap.has(session.id)
    ) {
      return;
    }
    void personalizationStore.loadSessionPersonalization(session.id);
  }, [session.id]);
  const { isEditing, editValue, setEditValue, inputRef, handleRename, handleKeyDown } =
    useInlineRename(session);
  const suppressRunning = appController.managerSession.shouldSuppressManagerSessionRunning(session.id);
  const gatewaySourceSession = appController.managerSession.getGatewaySourceSession();
  const hasMainUnread =
    session.unread ||
    (gatewaySourceSession?.id === session.id && appController.managerSession.mainSessionUnread);
  const manualUnread = appController.managerSession.isManagerManualUnread(session.id);
  const showMainUnread = manualUnread || (!isSelected && hasMainUnread);
  const project = appController.managerSession.project;
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [dropdownPos, setDropdownPos] = useState<DropdownPosition>({ x: 0, y: 0 });
  const [configureOpen, setConfigureOpen] = useState(false);
  const [configureInitialTab, setConfigureInitialTab] = useState<ConfigureTab>('identity');
  const [configureSkillsView, setConfigureSkillsView] = useState<'installed' | 'recommended'>(
    'recommended',
  );
  const [configurePluginView, setConfigurePluginView] = useState<'installed' | 'recommended'>(
    'recommended',
  );
  const [confirmManagerAction, setConfirmManagerAction] = useState<'archive' | 'delete' | null>(null);
  const hasLinkedIM = appController.gateway.hasActiveManagerBindings(session.id);
  const hasArchivableContent =
    session.totalTurnCount > 0 ||
    session.chatTurns.length > 0 ||
    session.pendingTurns.length > 0 ||
    Boolean(session.sidebarPreviewText);

  // Consume external configure requests (e.g., from the Chatbox Plugins
  // toolbar button, which cannot import Workbench internals directly).
  useEffect(() => {
    const request = appController.managerSession.pendingConfigureRequest;
    if (!request || request.sessionId !== session.id) return;
    const tab = (['identity', 'skills', 'plugin', 'memory-soul'] as ConfigureTab[]).includes(
      request.initialTab as ConfigureTab,
    )
      ? (request.initialTab as ConfigureTab)
      : 'identity';
    const normalizedTab = normalizeConfigureTab(tab, hostedIntegrationService);
    setConfigureInitialTab(normalizedTab);
    if (normalizedTab === 'skills') setConfigureSkillsView(request.initialView ?? 'installed');
    if (normalizedTab === 'plugin') setConfigurePluginView(request.initialView ?? 'installed');
    setConfigureOpen(true);
    appController.managerSession.clearConfigureRequest();
  }, [appController.managerSession.pendingConfigureRequest, hostedIntegrationService, session.id]);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setDropdownPos({ x: e.clientX, y: e.clientY });
    setDropdownOpen(true);
  }, []);

  const performDelete = useCallback(async () => {
    if (!project) return;
    if (appController.gateway.hasActiveManagerBindings(session.id)) {
      await appController.gateway.removeManagerBindings(session.id);
    }
    await project.deleteSession(session.id);
  }, [project, session.id]);

  const performArchive = useCallback(async () => {
    if (!project || !hasArchivableContent) return;
    if (appController.gateway.hasActiveManagerBindings(session.id)) {
      await appController.gateway.removeManagerBindings(session.id);
    }
    await project.archiveSession(session.id);
    showArchiveSuccessMessage('manager');
  }, [hasArchivableContent, project, session.id]);

  const handleDelete = useCallback(() => {
    setConfirmManagerAction('delete');
  }, []);

  const handleArchive = useCallback(() => {
    if (hasLinkedIM) {
      setConfirmManagerAction('archive');
      return;
    }
    void performArchive().catch(error => {
      appViewModel.showErrorToast(t`Failed to archive Manager`, error);
    });
  }, [hasLinkedIM, performArchive]);

  const handleConfirmManagerAction = useCallback(async () => {
    const action = confirmManagerAction;
    if (!action) return;
    try {
      if (action === 'archive') {
        await performArchive();
      } else {
        await performDelete();
      }
      setConfirmManagerAction(null);
    } catch (error) {
      appViewModel.showErrorToast(
        action === 'archive' ? t`Failed to archive Manager` : t`Failed to delete Manager`,
        error,
      );
    }
  }, [confirmManagerAction, performArchive, performDelete]);

  const handleTogglePin = useCallback(() => {
    session.setPinState(!session.pinned);
  }, [session]);

  const handleOpenPersonalization = useCallback(() => {
    setDropdownOpen(false);
    setConfigureInitialTab('identity');
    setConfigureSkillsView('recommended');
    setConfigurePluginView('recommended');
    setConfigureOpen(true);
  }, []);

  const description = personalizationStore.getSessionDescription(session.id);
  const previewText =
    session.sidebarPreviewText ||
    description ||
    t`I'm your personal Project Manager. Tell me your goal, and I'll handle the rest.`;

  return (
    <>
      <button
        type='button'
        data-onboarding-id={onboardingId}
        className={clsx(
          'group flex w-full cursor-pointer items-center gap-2 rounded-[8px] p-1.5 text-left transition-colors',
          isActive
            ? 'bg-background-deck-leftbutton-v2 text-black-clear-85-v2'
            : 'text-black-clear-85-v2 hover:bg-background-deck-leftbutton-v2',
        )}
        onClick={onClick}
        onContextMenu={handleContextMenu}
      >
        {/* Avatar 28px */}
        <div className='flex size-7 shrink-0 items-center justify-center'>
          {sessionAvatar?.avatarColor === 'custom' && sessionAvatar?.customAvatar ? (
            <img
              src={sessionAvatar.customAvatar}
              alt='avatar'
              className='size-7 rounded-full object-cover'
            />
          ) : sessionAvatar?.avatarColor ? (
            <PresetAvatar avatar={sessionAvatar.avatarColor as AvatarColor} size={28} />
          ) : (
            // Avatar not loaded yet: render a neutral placeholder instead of
            // letting PresetAvatar fall back to the default 'green'. The backend
            // assigns the avatar (often a non-green color) asynchronously, and a
            // green fallback here would visibly flip to the real color once the
            // per-session personalization resolves.
            <div className='size-7 shrink-0 animate-pulse rounded-full bg-default-200' />
          )}
        </div>

        {/* Stacked title + subtitle */}
        <div className='flex min-w-0 flex-1 flex-col items-start justify-center'>
          {isEditing ? (
            <input
              ref={inputRef}
              type='text'
              value={editValue}
              onChange={e => setEditValue(e.target.value)}
              onBlur={handleRename}
              onKeyDown={handleKeyDown}
              onClick={e => e.stopPropagation()}
              className='h-5 w-full rounded border border-black-clear-6-v2 bg-transparent px-[3px] py-0 text-[13px] leading-5 text-black-clear-85-v2 outline-none'
            />
          ) : (
            <div className='flex w-full items-center gap-[4px]'>
              <span className='min-w-0 flex-1 truncate text-[13px] leading-5 text-black-clear-85-v2'>
                {displayName}
              </span>
            </div>
          )}
          {previewText && (
            <span className='w-full truncate text-[11px] leading-4 text-black-clear-45-v2'>
              {previewText}
            </span>
          )}
        </div>

        {/* Right column: status icon 常显，hover 时在其左侧显示时间 + 操作，与标题行对齐 */}
        <div className='flex h-5 shrink-0 items-center justify-end gap-2 self-start'>
          <div className='hidden items-center gap-2 group-hover:flex'>
            <span className='text-[13px] leading-5 text-black-clear-45-v2'>
              {formatCompactTime(session.runStartedAt || session.createdAt)}
            </span>
            <span
              role='button'
              tabIndex={-1}
              className='flex size-4 cursor-pointer items-center justify-center text-black-clear-45-v2 hover:text-black-clear-85-v2'
              onClick={e => {
                e.stopPropagation();
                setDropdownPos({ x: e.clientX, y: e.clientY });
                setDropdownOpen(true);
              }}
            >
              <MoreIcon size={16} />
            </span>
          </div>
          <ManagerSessionStatusIcon
            session={session}
            unread={showMainUnread}
            suppressRunning={suppressRunning}
          />
        </div>
      </button>
      <ManagerSessionDropdown
        session={session}
        onTogglePin={handleTogglePin}
        isPinned={session.pinned}
        onRename={handleOpenPersonalization}
        onDelete={handleDelete}
        onArchive={isLastSession ? undefined : handleArchive}
        isArchiveDisabled={!hasArchivableContent}
        onLinkIM={onLinkIM}
        linkedIMTypes={linkedIMTypes}
        isLastSession={isLastSession}
        isOpen={dropdownOpen}
        onOpenChange={setDropdownOpen}
        position={dropdownPos}
      />
      <ManagerConfigureModal
        isOpen={configureOpen}
        onClose={() => setConfigureOpen(false)}
        session={session}
        initialTab={configureInitialTab}
        initialSkillsView={configureSkillsView}
        initialPluginView={configurePluginView}
      />
      <DeleteConfirmationModal
        isOpen={confirmManagerAction === 'delete'}
        onOpenChange={open => !open && setConfirmManagerAction(null)}
        title={t`Delete manager`}
        description={
          hasLinkedIM
            ? t`Deleting this Manager will also delete all linked channel conversations.`
            : t`Are you sure you want to delete this Manager? This action cannot be undone.`
        }
        onConfirm={() => handleConfirmManagerAction()}
      />
      <V2Modal
        isOpen={confirmManagerAction === 'archive'}
        onOpenChange={open => !open && setConfirmManagerAction(null)}
        placement='center'
        showCloseButton
        header={t`Archive Manager`}
        className='w-[480px] max-w-[calc(100vw-32px)]'
        classNames={{
          base: 'border-[0.5px] border-black-clear-10-v2',
          body: 'min-h-0 max-h-none overflow-visible pt-3',
          wrapper: 'items-center justify-center',
        }}
        footerContent={
          <>
            <V2Button
              variant='secondary'
              size={32}
              onPress={() => setConfirmManagerAction(null)}
            >
              {t`Cancel`}
            </V2Button>
            <V2Button
              variant='primary'
              size={32}
              onPress={handleConfirmManagerAction}
            >
              {t`Archive`}
            </V2Button>
          </>
        }
      >
        <div className='text-[13px] leading-5 text-black-clear-65-v2'>
          {t`Archiving this Manager will also archive all linked channel conversations.`}
        </div>
      </V2Modal>
    </>
  );
});

const IMChannelItem = observer(function IMChannelItem({
  channel,
  session,
  isPinned,
  isActive,
  onClick,
  onTogglePin,
  onDelete,
}: {
  channel: GatewayChannelInfo;
  session?: SessionModel;
  isPinned: boolean;
  isActive: boolean;
  onClick: () => void;
  onTogglePin: () => void;
  onDelete: () => void;
}) {
  const gateway = appController.gateway;
  const channelAccountId = channel.accountId ?? getGatewayConversationAccountId(channel.conversationId);
  const displayStatus = gateway.getChannelStatus(channel.channelType, channelAccountId);
  // 'connected' / 'initial' 不算异常态；其他状态（disconnected / needs_attention）触发降级 + 内联图标。
  const isAbnormal = displayStatus !== 'connected' && displayStatus !== 'initial';
  const statusDot =
    channel.unread
      ? { className: 'bg-success-500', label: t`Unread messages` }
      : displayStatus === 'needs_attention'
        ? { className: 'bg-danger-500', label: t`Connection disconnected` }
        : null;

  const showChannelLoading = !!channel.isLoading;
  // IM channel items always show the IM conversation name (e.g. the Feishu
  // conversation title); fall back to the session / personalization name only
  // when the IM name is not resolved yet.
  const [sessionRoleName, setSessionRoleName] = useState('');
  const displayName = channel.target || session?.name?.trim() || sessionRoleName;
  const linkedManagerName = sessionRoleName || session?.name?.trim();
  const subtitleText = linkedManagerName ? t`Linked to ${linkedManagerName}` : t`Linked to Manager`;
  const lastActivityTime = formatCompactTime(channel.lastTimestamp);
  const statusIndicator = showChannelLoading ? (
    <LoaderCircle className='size-3 shrink-0 animate-spin-slow text-default-500' />
  ) : statusDot ? (
    <span
      className={clsx('size-1 rounded-full', statusDot.className)}
      aria-label={statusDot.label}
    />
  ) : displayStatus === 'disconnected' ? (
    <ChannelsBroadcastIcon
      size={12}
      className='text-status-warning-warning-v2'
      aria-label={t`Waiting for connection`}
    />
  ) : null;
  const statusTooltipLabel =
    statusDot?.label ?? (displayStatus === 'disconnected' ? t`Waiting for connection` : null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [dropdownPos, setDropdownPos] = useState<DropdownPosition>({ x: 0, y: 0 });

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    void ipcService.file.readManagerPersonalizationForSession(session.id).then(snapshot => {
      if (cancelled) return;
      setSessionRoleName(snapshot.roleName || '');
      personalizationStore.setSessionAvatar(
        session.id,
        snapshot.avatar || 'green',
        snapshot.customAvatar,
      );
    });
    return () => {
      cancelled = true;
    };
  }, [session?.id]);

  const handleContextMenu = useCallback((event: React.MouseEvent) => {
    event.preventDefault();
    setDropdownPos({ x: event.clientX, y: event.clientY });
    setDropdownOpen(true);
  }, []);

  return (
    <>
      <button
        type='button'
        className={clsx(
          'group flex w-full cursor-pointer items-center gap-[8px] rounded-[8px] p-[6px] text-left transition-colors',
          isActive
            ? 'bg-background-deck-leftbutton-v2 text-black-clear-85-v2'
            : 'text-black-clear-85-v2 hover:bg-background-deck-leftbutton-v2',
        )}
        onClick={onClick}
        onContextMenu={handleContextMenu}
      >
      <div className={clsx('flex size-7 shrink-0 items-center justify-center', isAbnormal && 'opacity-45')}>
        <ChannelTypeIcon channelType={channel.channelType} className='size-7 flex-none' />
      </div>

      <div className='flex min-w-0 flex-1 flex-col items-start justify-center'>
        <div className='flex w-full items-center gap-1.5'>
          <span
            className={clsx(
              'min-w-0 flex-1 truncate text-[13px] leading-5',
              isAbnormal ? 'text-black-clear-45-v2' : 'text-black-clear-85-v2',
            )}
          >
            {displayName}
          </span>
        </div>
        <span className='w-full truncate text-[11px] leading-4 text-black-clear-45-v2'>
          {subtitleText}
        </span>
      </div>

      <div className='flex h-5 min-w-4 shrink-0 items-center justify-end gap-2 self-start'>
        <div className='hidden items-center gap-2 group-hover:flex'>
          {lastActivityTime && (
            <span className='text-[13px] leading-5 text-black-clear-45-v2'>
              {lastActivityTime}
            </span>
          )}
          <Tooltip content={t`More`} placement='top' delay={300}>
            <span
              role='button'
              tabIndex={-1}
              className='flex size-4 cursor-pointer items-center justify-center text-black-clear-45-v2 hover:text-black-clear-85-v2'
              onClick={e => {
                e.stopPropagation();
                setDropdownPos({ x: e.clientX, y: e.clientY });
                setDropdownOpen(true);
              }}
            >
              <MoreIcon size={16} />
            </span>
          </Tooltip>
        </div>
        {statusIndicator ? (
          statusTooltipLabel ? (
            <Tooltip content={statusTooltipLabel} placement='top' delay={300}>
              <span className='flex size-4 shrink-0 items-center justify-center'>
                {statusIndicator}
              </span>
            </Tooltip>
          ) : (
            <span className='flex size-4 shrink-0 items-center justify-center'>
              {statusIndicator}
            </span>
          )
        ) : null}
      </div>
      </button>
      <ManagerSessionDropdown
        context='im-channel'
        onTogglePin={onTogglePin}
        isPinned={isPinned}
        onDelete={onDelete}
        isOpen={dropdownOpen}
        onOpenChange={setDropdownOpen}
        position={dropdownPos}
      />
    </>
  );
});

function getSidebarChannelTelemetryExt(
  channel: GatewayChannelInfo,
  managerName?: string,
): IMChannelTelemetryExt {
  return {
    channel_type: isConfigurableChannelType(channel.channelType) ? channel.channelType : undefined,
    manager_id: channel.sessionId,
    manager_name: managerName,
    manager_session_id: channel.sessionId,
    channel_id: channel.conversationId || channel.channelId,
    channel_name: channel.target,
    chat_type:
      channel.handle?.sessionType === 'group' || channel.handle?.sessionType === 'channel'
        ? 'group'
        : undefined,
    connection_id: channel.bindingId,
  };
}


// 待匹配 (pending pairing) 列表项：来自外部 IM 用户但还没和某个 manager 配对的入站消息。
// 点击后路由到 PendingPairingView，主区显示验证表单；配对成功后会自动跳到 backend
// createChannelSession 出来的那条 channel session（依赖 GatewayService 的 session:created hotfix）。
const PendingPairingItem = observer(function PendingPairingItem({
  channel,
  isActive,
  onClick,
}: {
  channel: PendingPairingChannel;
  isActive: boolean;
  onClick: () => void;
}) {
  const meta = isConfigurableChannelType(channel.channelType)
    ? CHANNEL_SETUP_META[channel.channelType]
    : null;
  const displayName = meta ? `${t`Link`} ${meta.label}` : `${t`Link`} ${channel.channelType}`;
  return (
    <button
      type='button'
      className={clsx(
        'group flex w-full cursor-pointer items-center gap-[8px] rounded-[8px] p-[6px] text-left transition-colors',
        isActive
          ? 'bg-background-deck-leftbutton-v2 text-black-clear-85-v2'
          : 'text-black-clear-85-v2 hover:bg-background-deck-leftbutton-v2',
      )}
      onClick={onClick}
    >
      <div className='flex size-7 shrink-0 items-center justify-center'>
        <ChannelTypeIcon channelType={channel.channelType} className='size-7 flex-none' />
      </div>
      <div className='flex min-w-0 flex-1 flex-col items-start justify-center'>
        <div className='flex w-full items-center gap-[6px]'>
          <span className='min-w-0 flex-1 truncate text-[13px] leading-5 text-black-clear-85-v2'>
            {displayName}
          </span>
          <ChannelsBroadcastIcon
            size={12}
            className='shrink-0 text-status-warning-warning-v2'
            aria-label={t`Waiting for Link`}
          />
        </div>
        <span className='w-full truncate text-[11px] leading-4 text-black-clear-45-v2'>
          <Trans>Waiting for Link</Trans>
        </span>
      </div>
    </button>
  );
});

// 主区当前展开 channel-setup 引导页时，sidebar 同步显示的高亮入口。
const ActiveChannelSetupItem = observer(function ActiveChannelSetupItem({
  meta,
  channelType,
  isActive,
  onClick,
}: {
  meta: (typeof CHANNEL_SETUP_META)[ConfigurableChannelType];
  channelType: ConfigurableChannelType;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type='button'
      className={clsx(
        'group flex w-full cursor-pointer items-center gap-[8px] rounded-[8px] p-[6px] text-left transition-colors',
        isActive
          ? 'bg-background-deck-leftbutton-v2 text-black-clear-85-v2'
          : 'text-black-clear-85-v2 hover:bg-background-deck-leftbutton-v2',
      )}
      onClick={onClick}
    >
      <div className='flex size-7 shrink-0 items-center justify-center'>
        <ChannelTypeIcon channelType={channelType} className='size-7 flex-none' />
      </div>
      <div className='flex min-w-0 flex-1 flex-col items-start justify-center'>
        <span className='w-full truncate text-[13px] leading-5 text-black-clear-85-v2'>
          {`${t`Link`} ${meta.label}`}
        </span>
        <span className='w-full truncate text-[11px] leading-4 text-black-clear-45-v2'>
          <Trans>Waiting for Link</Trans>
        </span>
      </div>
      <div className='flex h-5 min-w-4 shrink-0 items-center justify-end self-start pt-[2px]'>
        <ChannelsBroadcastIcon
          size={12}
          className='shrink-0 text-status-warning-warning-v2'
          aria-label={t`Waiting for Link`}
        />
      </div>
    </button>
  );
});

import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ExpandLargeWindowIcon, MoreIcon, TaskIcon } from '@verdent/design/icons';
import { IconButton, Tooltip } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { Activity, type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import { AssistantAvatar } from '@/components/ChatMessage/components/MessageList/assistant-message/AssistantAvatar';
import { ChannelTypeIcon } from '@/components/HomePage/ChannelTypeIcon';
import type { ConfigurableChannelType } from '@/components/HomePage/channelSetupMeta';
import { logManagerSummaryDisplay } from '@/components/HomePage/HomeRightToolbar';
import { ManagerSessionLoadingFallback } from '@/components/HomePage/ManagerSessionLoadingFallback';
import { useManagerChatbox } from '@/components/HomePage/useManagerChatbox';
import { ConversationSearchPanel } from '@/components/ManagerTabs/ConversationSearchPanel';
import type { AvatarColor } from '@/components/SettingsPage/AnimatedAvatar';
import type { DropdownPosition } from '@/components/Workbench/SidebarView/ManagerSessionDropdown';
import { ManagerSessionDropdown } from '@/components/Workbench/SidebarView/ManagerSessionDropdown';
import { LspSearchIcon } from '@/generated/icons';
import { appController } from '@/models/AppController';
import { personalizationStore } from '@/models/PersonalizationStore';
import { topicStore } from '@/models/TopicStore';
import { ipcService } from '@/services/IPCService';
import { appViewModel } from '../../../AppViewModel';
import type { MainRouteView } from '../../types';
import type { WorkbenchModel } from '../../WorkbenchModel';
import { MainTitleBar } from '../MainTitleBar';
import { TerminalToggleButton } from '../TerminalToggleButton';
import {
  MANAGER_CENTER_MIN_WIDTH,
  ManagerSessionPanel,
  RIGHT_PANEL_MIN_WIDTH,
} from './ManagerSessionPanel';

export const ManagerSessionView: MainRouteView<'manager-session'> = observer(
  function ManagerSessionView({ route, model }) {
    useLingui();
    const sessionId = route.id;
    const routeChannelId = route.channelId;
    const managerSession = appController.managerSession;
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [dropdownPos, setDropdownPos] = useState<DropdownPosition>({ x: 0, y: 0 });
    const moreButtonRef = useRef<HTMLButtonElement>(null);
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [sessionPersonalization, setSessionPersonalization] = useState<{
      roleName: string;
      avatar: AvatarColor | 'custom';
      customAvatar: string;
    } | null>(null);
    // Manager 概览浮层开关，初始默认开；宽度阈值仅决定呈现形态，开关由此控制。
    const [summaryOpen, setSummaryOpen] = useState(true);
    // 概览内容是否为空，以及用户是否主动点开过（用于空态时仍允许手动展示）。
    const [summaryEmpty, setSummaryEmpty] = useState(false);
    const [summaryUserOpened, setSummaryUserOpened] = useState(false);
    const [summaryDetailResetKey, setSummaryDetailResetKey] = useState(0);
    const activeManagerSessionId = managerSession.session?.id;
    const activeManagerChannelId = managerSession.selectedGatewayChannelId;
    const activityMode = model.activeMainRoute.kind === 'manager-session' ? 'visible' : 'hidden';
    useEffect(
      () => topicStore.registerOnCloseSearch(() => setSearchOpen(false)),
      [],
    );

    // Switch manager session when route.id changes.
    useEffect(() => {
      if (!sessionId) return;
      const hasRouteChannelIntent = routeChannelId !== undefined;
      const normalizedRouteChannelId = routeChannelId ?? null;
      if (
        sessionId === activeManagerSessionId &&
        (!hasRouteChannelIntent || normalizedRouteChannelId === activeManagerChannelId)
      ) {
        return;
      }
      void managerSession.switchSession(
        sessionId,
        hasRouteChannelIntent ? normalizedRouteChannelId : undefined,
      );
    }, [sessionId, routeChannelId, activeManagerSessionId, activeManagerChannelId, managerSession]);

    useEffect(() => {
      let cancelled = false;
      const cached = personalizationStore.sessionRoleNameMap.get(sessionId);
      if (cached != null) {
        const avatarCache = personalizationStore.getSessionAvatar(sessionId);
        setSessionPersonalization({
          roleName: cached,
          avatar: (avatarCache?.avatarColor as AvatarColor | 'custom') || 'green',
          customAvatar: avatarCache?.customAvatar || '',
        });
      } else {
        setSessionPersonalization(null);
      }
      void personalizationStore.loadSessionPersonalization(sessionId).then(snapshot => {
        if (cancelled) return;
        setSessionPersonalization({
          roleName: snapshot.roleName,
          avatar: (snapshot.avatar as AvatarColor | 'custom') || 'green',
          customAvatar: snapshot.customAvatar,
        });
      });
      return () => {
        cancelled = true;
      };
    }, [sessionId]);

    const { session, project, workspace } = useManagerChatbox({ sessionId });
    const showEmbedded = appViewModel.activeRightPanel === 'embedded';
    const showTopicPanel = topicStore.replyPanelMessage !== null;
    const summaryPage =
      topicStore.activeTab === 'task'
        ? 'task'
        : showTopicPanel
          ? 'reply'
          : showEmbedded
            ? 'worker'
            : 'manager';
    const managerMainMinWidth =
      MANAGER_CENTER_MIN_WIDTH +
      (showEmbedded || showTopicPanel || searchOpen ? RIGHT_PANEL_MIN_WIDTH : 0);
    const workbenchMinWidth = Math.ceil(model.splitPanel.minimumTotalSize);

    const embeddedPane = appController.managerSession.embeddedSessionPane;
    const handleOpenEmbeddedInProjectPage = useCallback(() => {
      const ep = embeddedPane.resolvedProject;
      const ew = embeddedPane.resolvedWorkspace;
      const es = embeddedPane.resolvedSession;
      if (ep && ew && es) {
        // 先切到 Projects tab，再打开对应 task。
        appController.requestSidebarCatalogTab('projects');
        model.openProjectTaskRoute({
          projectId: ep.id,
          projectSource: ep.sourceKind,
          taskId: es.id,
          workspaceId: ew.id,
        });
      }
    }, [embeddedPane, model]);

    // 点击「修复它」时直接切到对应 channel-setup 路由，
    // WorkbenchModel.openMain 会把当前路由存入 previousMainRoute，
    // 配置完成后 ChannelSetupView.handleClose 恢复回原频道。
    const handleOpenChannelSetup = useCallback(
      (channelType: ConfigurableChannelType, managerSessionId?: string) => {
        model.openMain('channel-setup', { channelType, managerSessionId });
      },
      [model],
    );

    const handleMoreClick = useCallback(() => {
      if (dropdownOpen) {
        setDropdownOpen(false);
        return;
      }
      if (moreButtonRef.current) {
        const rect = moreButtonRef.current.getBoundingClientRect();
        setDropdownPos({ x: rect.left, y: rect.bottom + 4 });
        setDropdownOpen(true);
      }
    }, [dropdownOpen]);

    const handleDelete = useCallback(async () => {
      if (!project || !session) return;
      const channelInfo = managerSession.selectedGatewayChannel;
      if (channelInfo) {
        await managerSession.deleteChannelMessages(channelInfo.channelId, channelInfo.sessionId);
        return;
      }
      await project.deleteSession(session.id);
    }, [managerSession, project, session]);

    if (!session || !project || !workspace) {
      return <ManagerSessionLoadingFallback />;
    }

    const detailCollapsed = !model.isDetailOpen;
    const channelInfo = managerSession.selectedGatewayChannel
      ?? (session.gatewayChannelId ? managerSession.getGatewayChannelBySessionId(session.id) : undefined);
    const isChannelView = !!channelInfo || !!session.gatewayChannelId;
    // For IM channel sessions, show the IM conversation name directly; the
    // auto-generated session placeholder ("New manager") must not win.
    const channelSessionName = isChannelView
      ? channelInfo?.target ||
        managerSession.getGatewayTargetForSession(session.id) ||
        session.name ||
        sessionPersonalization?.roleName
      : undefined;
    // Read from MobX-observable store during render so that MobX tracks the
    // dependency and re-renders when personalization settings are saved.
    const storeRoleName = personalizationStore.sessionRoleNameMap.get(sessionId);
    const channelDisplayName = isChannelView
      ? channelSessionName || 'Channel'
      : storeRoleName || sessionPersonalization?.roleName || session.name || 'Manager';
    const sessionAvatar = personalizationStore.getSessionAvatar(sessionId);
    const panelSessionAvatarColor =
      sessionAvatar?.avatarColor || (session.gatewayChannelId ? 'green' : sessionPersonalization?.avatar);
    const panelSessionCustomAvatar =
      sessionAvatar?.customAvatar || (session.gatewayChannelId ? '' : sessionPersonalization?.customAvatar);

    const searchButton = (
      <Tooltip content={t`Search`} placement='bottom'>
        <button
          type='button'
          aria-label={t`Search`}
          className={`flex h-8 w-8 items-center justify-center rounded-[4px] transition-colors cursor-pointer ${searchOpen ? 'bg-background-deck-leftbutton-v2 text-black-clear-85-v2' : 'text-black-clear-65-v2 hover:bg-background-deck-leftbutton-v2 hover:text-black-clear-85-v2'}`}
          onClick={() => {
            const next = !searchOpen;
            if (next && summaryOpen) {
              setSummaryOpen(false);
              setSummaryUserOpened(false);
            }
            setSearchOpen(next);
            if (next) {
              appViewModel.setActiveRightPanel(null, { persist: false });
              topicStore.closeReplyPanel();
            }
          }}
        >
          <LspSearchIcon size={16} />
        </button>
      </Tooltip>
    );
    const chatTabsTrailing = searchButton;

    // 概览浮层 toggle：截图右上角红框位置，点击翻转 summaryOpen，激活态高亮。
    // 概览实际可见性：空态下仅在用户主动点开后展示。
    const summaryVisible = summaryOpen && (!summaryEmpty || summaryUserOpened);
    const summaryToggleButton = (
      <Tooltip content={t`Overview`} placement='bottom'>
        <button
          type='button'
          aria-label={t`Overview`}
          data-manager-summary-toggle
          className={`flex h-8 w-8 items-center justify-center rounded-[8px] transition-colors cursor-pointer ${summaryVisible ? 'bg-background-deck-leftbutton-v2 text-black-clear-85-v2' : 'text-black-clear-65-v2 hover:bg-background-deck-leftbutton-v2 hover:text-black-clear-85-v2'}`}
          style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
          onClick={() => {
            setSummaryDetailResetKey(prev => prev + 1);
            if (summaryVisible) {
              setSummaryOpen(false);
              setSummaryUserOpened(false);
            } else {
              setSummaryOpen(true);
              setSummaryUserOpened(true);
              logManagerSummaryDisplay(summaryPage);
            }
          }}
        >
          <TaskIcon size={16} />
        </button>
      </Tooltip>
    );

    const terminalToggleButton = (
      <TerminalToggleButton
        open={model.bottomTerminalOpen}
        onToggle={() => model.toggleBottomTerminal()}
      />
    );

    return (
      <>
        <Activity mode={activityMode}>
          <ManagerSessionVisibleLifecycle
            model={model}
            managerMainMinWidth={managerMainMinWidth}
            workbenchMinWidth={workbenchMinWidth}
          />
        </Activity>
        <ManagerSessionPanel
          sessionId={sessionId}
          messageId={route.messageId}
          sessionRoleName={channelSessionName ?? (storeRoleName || sessionPersonalization?.roleName || session.name)}
          sessionAvatarColor={panelSessionAvatarColor}
          sessionCustomAvatar={panelSessionCustomAvatar}
          onOpenChannelSetup={handleOpenChannelSetup}
          topicTopBarTrailing={undefined}
          titleBar={
            <MainTitleBar
              model={model}
              className='flex items-center gap-[6px] px-3'
              hasRightPanel={showEmbedded || showTopicPanel}
              trailing={
                <div className='flex items-center gap-1'>
                  {summaryToggleButton}
                  {terminalToggleButton}
                </div>
              }
            >
              <div className='flex size-4 shrink-0 items-center justify-center overflow-hidden'>
                {isChannelView && channelInfo ? (
                  <ChannelTypeIcon className="w-4 h-4" channelType={channelInfo.channelType} />
                ) : (
                  <AssistantAvatar
                    size={16}
                    avatarColor={
                      panelSessionAvatarColor === 'custom'
                        ? 'custom'
                        : (panelSessionAvatarColor || personalizationStore.avatarColor) as AvatarColor
                    }
                    customAvatar={panelSessionCustomAvatar || personalizationStore.customAvatar}
                    showName={false}
                    animated={false}
                    useWebp
                  />
                )}
              </div>
              <p className='shrink-0 whitespace-nowrap text-[14px] font-semibold leading-5 text-black-clear-85-v2'>
                {channelDisplayName}
              </p>

              <button
                ref={moreButtonRef}
                type='button'
                className='hidden size-5 shrink-0 items-center justify-center rounded p-[3px] hover:bg-black-clear-6-v2'
                style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
                onClick={handleMoreClick}
              >
                <MoreIcon size={14} className='text-black-clear-85-v2' />
              </button>
            </MainTitleBar>
          }
          embeddedTopBarTrailing={
            showEmbedded ? (
              <IconButton
                icon={<ExpandLargeWindowIcon size={14} />}
                size='sm'
                tooltip={t`Open task`}
                onPress={handleOpenEmbeddedInProjectPage}
              />
            ) : undefined
          }
          onOpenEmbeddedInProjectPage={handleOpenEmbeddedInProjectPage}
          rightPanel={null}
          onCloseRightPanel={undefined}
          searchPanel={
            searchOpen
              ? ({ onLocateInFeed }) => (
                  <ConversationSearchPanel
                    chatTurns={managerSession.currentViewChatTurns}
                    query={searchQuery}
                    onQueryChange={setSearchQuery}
                    onClose={() => setSearchOpen(false)}
                    onLocateInFeed={onLocateInFeed}
                  />
                )
              : undefined
          }
          chatTabsTrailing={chatTabsTrailing}
          summaryOpen={summaryOpen}
          onSummaryOpenChange={setSummaryOpen}
          summaryHideWhenEmpty={!summaryUserOpened}
          summaryRenderWhenOpen={!summaryEmpty || summaryUserOpened}
          onSummaryEmptyChange={setSummaryEmpty}
          resetSummaryStateKey={summaryDetailResetKey}
          activityMode={activityMode}
          model={model}
        />

        <ManagerSessionDropdown
          session={session}
          // [HIDDEN] temporarily hidden for multi-session removal
          // onRename={isChannelSession ? undefined : handleRename}
          onDelete={workspace.managerSessionCount <= 1 ? undefined : handleDelete}
          // onArchive={handleArchive}
          isLastSession={workspace.managerSessionCount <= 1}
          isOpen={dropdownOpen}
          onOpenChange={setDropdownOpen}
          position={dropdownPos}
        />
      </>
    );
  },
);

function ManagerSessionVisibleLifecycle({
  model,
  managerMainMinWidth,
  workbenchMinWidth,
}: {
  model: WorkbenchModel;
  managerMainMinWidth: number;
  workbenchMinWidth: number;
}) {
  useEffect(() => {
    model.splitPanel.setMin('main', managerMainMinWidth);
    return () => {
      model.splitPanel.setMin('main', MANAGER_CENTER_MIN_WIDTH);
    };
  }, [managerMainMinWidth, model]);

  useEffect(() => {
    if (workbenchMinWidth <= 0) return;

    let cancelled = false;
    const layoutSyncFrame = window.requestAnimationFrame(() => {
      void (async () => {
        await ipcService.client.setWindowMinimumSize({
          width: workbenchMinWidth,
          enforce: false,
        });

        const [isFullScreen, isMaximized, bounds] = await Promise.all([
          ipcService.client.getFullScreen(),
          ipcService.client.isMaximized(),
          ipcService.client.getWindowBounds(),
        ]);

        if (cancelled || isFullScreen || isMaximized || !bounds) return;
        if (bounds.width >= workbenchMinWidth) return;

        await ipcService.client.resizeWindow({ width: workbenchMinWidth });
      })();
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(layoutSyncFrame);
    };
  }, [workbenchMinWidth]);

  return null;
}

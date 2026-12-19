import { t } from '@lingui/core/macro';
import type { ChatboxSendData, ChatboxSendSource } from '@verdent/app-shared-ui';
import { Folder2Icon } from '@verdent/design/icons';
import type { UserMessageBody } from '@verdent/shared';
import { messageSerializer } from '@verdent/shared/functions';
import { Allotment } from 'allotment';
import clsx from 'clsx';
import { reaction } from 'mobx';
import { observer } from 'mobx-react-lite';
import {
  Activity,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { ArchivedSessionPanel } from '@/components/ArchivedSessionPanel';
import { Chatbox } from '@/components/Chatbox/Chatbox';
import { ChatboxData } from '@/components/Chatbox/ChatboxData';
import type { ManagerRollbackHistoryResetRequest } from '@/components/ChatMessage/context/ChatMessageContext';
import { ComposioDailyLimitBanner } from '@/components/ComposioDailyLimitBanner/ComposioDailyLimitBanner';
import type { FeedSearchOccurrenceContext } from '@/components/ConversationSearch';
import { useDeferredMeasurement } from '@/components/common/useDeferredMeasurement';
import { ChannelEmptyGuide } from '@/components/HomePage/ChannelEmptyGuide';
import { ChannelFixBar } from '@/components/HomePage/ChannelFixBar';
import {
  type ConfigurableChannelType,
  isConfigurableChannelType,
} from '@/components/HomePage/channelSetupMeta';
import { ManagerSummaryPanel, TaskListPanel } from '@/components/HomePage/HomeRightToolbar';
import { ManagerBuiltinGreeting } from '@/components/HomePage/ManagerBuiltinGreeting';
import { ManagerEmbeddedSessionPane } from '@/components/HomePage/ManagerEmbeddedSessionPane';
import { ManagerSessionBranding } from '@/components/HomePage/ManagerSessionBranding';
import { ManagerSessionLoadingFallback } from '@/components/HomePage/ManagerSessionLoadingFallback';
import { getManagerChannelFixAction } from '@/components/HomePage/managerChannelFixStatus';
import { useManagerChannelDisplay } from '@/components/HomePage/useManagerChannelDisplay';
import { useManagerChatbox } from '@/components/HomePage/useManagerChatbox';
import { ArtifactsTab } from '@/components/ManagerTabs/ArtifactsTab';
import { ManagerChatTabs } from '@/components/ManagerTabs/ManagerChatTabs';
import { MessageReplyPanel } from '@/components/ManagerTabs/MessageReplyPanel';
import {
  createManagerSearchLocateTarget,
  type ManagerFeedLocateTarget,
} from '@/components/ManagerTabs/managerFeedLocate';
import {
  getReplyMessageCount,
  PendingRepliesBanner,
} from '@/components/ManagerTabs/PendingRepliesBanner';
import { TaskTab } from '@/components/ManagerTabs/TaskTab';
import { useManagerFeedLocate } from '@/components/ManagerTabs/useManagerFeedLocate';
import { NextPromptPluginAuthorizationBanner } from '@/components/NextPromptPluginAuthorization/NextPromptPluginAuthorizationBanner';
import { nextPromptPluginAuthorizationController } from '@/components/NextPromptPluginAuthorization/nextPromptPluginAuthorization';
import { NewTaskQuickActions } from '@/components/QuickActions/NewTaskQuickActions';
import { QUICK_ACTIONS_DEMO } from '@/components/QuickActions/quickActionsConfig';
import { useManagerQuickActions } from '@/components/QuickActions/useManagerQuickActions';
import { useQuickActionChatboxController } from '@/components/QuickActions/useQuickActionChatboxController';
import { SessionConversationSurface } from '@/components/SessionConversationSurface';
import type { AvatarColor } from '@/components/SettingsPage/AnimatedAvatar';
import type { InitialNavigationIntent } from '@/components/VirtualScroll';
import { STANDALONE_WORKSPACE_ID } from '@/components/Workbench/DetailView/views/extension/standaloneEditorIds';
import { LAYOUT_WIDTHS } from '@/constants/layout';
import { appController } from '@/models/AppController';
import { personalizationStore } from '@/models/PersonalizationStore';
import { topicStore } from '@/models/TopicStore';
import { openFileIntent } from '@/services/editor/openFileIntent';
import { ipcService } from '@/services/IPCService';
import { AddToChatTarget, useAddToChatControllerBinding } from '../../../AddToChat';
import { appViewModel } from '../../../AppViewModel';
import {
  buildReplyThreadSendMetadata,
  buildReplyThreadSendSnapshot,
} from './managerReplySendContext';
import { shouldApplyManagerRollbackScroll } from './managerRollbackScrollTarget';

export const MANAGER_CENTER_MIN_WIDTH = 376;
export const RIGHT_PANEL_MIN_WIDTH = 376;
const TASK_CENTER_DEFAULT_WIDTH = 240;

function isNewCommandMessage(message: UserMessageBody) {
  return message.content.some(block =>
    block.content.some(node => node.type === 'command' && node.command === 'new'),
  );
}

interface ManagerSessionPanelProps {
  sessionId: string;
  messageId?: number;
  className?: string;
  centerPanelClassName?: string;
  titleBar?: ReactNode;
  embeddedTopBarTrailing?: ReactNode;
  onOpenEmbeddedInProjectPage?: () => void;
  disableRightPanel?: boolean;
  /** 右侧面板类型：由父组件本地 state 控制，避免与 HomePage 共享 activeRightPanel */
  rightPanel?: 'task' | null;
  onCloseRightPanel?: () => void;
  /**
   * Workbench 路径下注入：直接通过 `model.openMain('channel-setup', ...)` 切主区路由。
   * 不传则回退到 `appController.openManagerChannelSetup`（用于 Home 路径兼容）。
   * 注入后避免在 Workbench 中污染全局 `managerSetupChannelType`，防止 sidebar
   * 兜底逻辑挂出"链接 X"幽灵项。
   */
  onOpenChannelSetup?: (channelType: ConfigurableChannelType, managerSessionId?: string) => void;
  topicTopBarTrailing?: ReactNode;
  /** 搜索面板，渲染在右侧面板区域顶部 */
  searchPanel?:
    | ReactNode
    | ((props: {
        onLocateInFeed: (target: ManagerFeedLocateTarget) => void | Promise<unknown>;
      }) => ReactNode);
  /** 渲染在 ManagerChatTabs（Chat/Artifacts/Task）右侧的附加内容 */
  chatTabsTrailing?: ReactNode;
  /**
   * Manager 概览浮层是否打开。由上层 toggle button 控制，初始默认开。
   * 宽度阈值仅决定呈现形态（内置占位 / 悬浮覆盖），开关完全由此 prop 控制。
   */
  summaryOpen?: boolean;
  /** 控制 Manager 概览浮层开关的回调，允许子组件根据容器宽度主动通知父组件切换形态 */
  onSummaryOpenChange?: (open: boolean) => void;
  /** 手动点击概览按钮时重置 More 详情态。自动宽度切换不应重置。 */
  resetSummaryDetailKey?: number;
  /** 手动点击概览按钮时重置 summary 内部 UI 状态。自动宽度切换不应重置。 */
  resetSummaryStateKey?: number;
  /** 概览内容为空时是否隐藏（用户主动点开时传 false 强制展示空态） */
  summaryHideWhenEmpty?: boolean;
  /** 概览在 open 状态下是否应实际渲染（空态且未主动点开时为 false，避免占位） */
  summaryRenderWhenOpen?: boolean;
  /** 概览内容是否为空的变更通知，供外层决定按钮高亮与自动显隐 */
  onSummaryEmptyChange?: (empty: boolean) => void;
  /** Per-session role name from SOUL.md, passed through to chat context */
  sessionRoleName?: string;
  /** Per-session avatar color from SOUL.md, passed through to chat context */
  sessionAvatarColor?: string;
  /** Per-session custom avatar from SOUL.md, passed through to chat context */
  sessionCustomAvatar?: string;
  activityMode: 'visible' | 'hidden';
  model?: {
    bottomTerminalOpen: boolean;
    setBottomTerminalOpen: (open: boolean) => void;
    isLayoutAnimating?: boolean;
  };
}

/** 概览浮层固定宽度 */
const SUMMARY_PANEL_WIDTH = 320;
/**
 * 会话区域宽度大于等于此值时：概览以内联列展示，且仅在此宽度以上才会自动展开；
 * 低于此值时不主动展示覆层，只有用户主动切换才以浮层覆盖展示。
 */
const SUMMARY_INLINE_MIN_WIDTH = 1152;
const SUMMARY_DOCK_WIDTH = SUMMARY_PANEL_WIDTH + 12;
const SUMMARY_DOCK_TRANSITION_MS = 180;

type SummaryAnchor = {
  left: number;
  top: number;
  containerTop: number;
  width: number;
  height: number;
  mainRight: number;
};

type SummaryPresentationMode = 'hidden' | 'inline-dock' | 'floating-overlay';

function getSummaryPresentationMode({
  showManagerSummaryInFeed,
  showRightPanel,
  summaryAnchor,
  allowNarrowFloatingSummary,
}: {
  showManagerSummaryInFeed: boolean;
  showRightPanel: boolean;
  summaryAnchor: SummaryAnchor | null;
  allowNarrowFloatingSummary: boolean;
}): SummaryPresentationMode {
  if (!showManagerSummaryInFeed) return 'hidden';
  if (!showRightPanel && summaryAnchor && summaryAnchor.width >= SUMMARY_INLINE_MIN_WIDTH) {
    return 'inline-dock';
  }
  if (showRightPanel || allowNarrowFloatingSummary) return 'floating-overlay';
  return 'hidden';
}

function SummaryDockTransition({
  dockKey,
  paddingTop = 12,
  children,
}: {
  dockKey: string;
  paddingTop?: number;
  children: ReactNode;
}) {
  const [entered, setEntered] = useState(false);
  const animatedDockKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (animatedDockKeyRef.current === dockKey) {
      setEntered(true);
      return;
    }

    animatedDockKeyRef.current = dockKey;
    setEntered(false);
    const frameId = window.requestAnimationFrame(() => {
      setEntered(true);
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [dockKey]);

  return (
    <div
      className='relative min-h-0 shrink-0 overflow-hidden'
      style={{
        width: entered ? SUMMARY_DOCK_WIDTH : 0,
        flexBasis: entered ? SUMMARY_DOCK_WIDTH : 0,
        transition: `width ${SUMMARY_DOCK_TRANSITION_MS}ms cubic-bezier(0.2, 0, 0, 1), flex-basis ${SUMMARY_DOCK_TRANSITION_MS}ms cubic-bezier(0.2, 0, 0, 1)`,
        contain: 'layout paint',
      }}
    >
      <div
        className='absolute top-0 right-0 flex min-h-0 flex-col items-stretch pr-3 pb-4'
        style={{
          width: SUMMARY_DOCK_WIDTH,
          paddingTop,
          opacity: entered ? 1 : 0,
          transition: 'opacity 140ms cubic-bezier(0.2, 0, 0, 1)',
          willChange: 'opacity',
        }}
      >
        {children}
      </div>
    </div>
  );
}

function SummaryInlineOverlay({
  onClose,
  children,
}: {
  onClose?: () => void;
  children: ReactNode;
}) {
  return (
    <>
      <div className='absolute inset-0 z-[55]' onClick={onClose} aria-hidden='true' />
      <div className='absolute top-0 right-4 z-[56] flex w-[320px] flex-col h-fit max-h-[calc(100%-16px)]'>
        {children}
      </div>
    </>
  );
}

/**
 * Full-featured panel for a manager session:
 * Allotment split (conversation surface | embedded session detail panel).
 */
export const ManagerSessionPanel = observer(function ManagerSessionPanel({
  sessionId,
  messageId,
  className,
  centerPanelClassName: centerPanelClassNameOverride,
  titleBar,
  embeddedTopBarTrailing,
  onOpenEmbeddedInProjectPage,
  disableRightPanel = false,
  rightPanel,
  onCloseRightPanel,
  onOpenChannelSetup,
  topicTopBarTrailing,
  searchPanel,
  chatTabsTrailing,
  summaryOpen = true,
  onSummaryOpenChange,
  resetSummaryDetailKey = 0,
  resetSummaryStateKey = 0,
  summaryHideWhenEmpty = true,
  summaryRenderWhenOpen = true,
  onSummaryEmptyChange,
  sessionRoleName,
  sessionAvatarColor,
  sessionCustomAvatar,
  activityMode,
  model,
}: ManagerSessionPanelProps) {
  const managerSession = appController.managerSession;
  const managerChatboxData = managerSession.getChatboxDataForSession(sessionId);
  const newManagerExperienceSessionIdsRef = useRef(new Set<string>());
  const { avatarColor: globalAvatarColor, customAvatar: globalCustomAvatar } = personalizationStore;
  const SCROLLER_ID = `manager-session-scroller-${sessionId}`;
  const [scrollToBottomRequestKey, requestScrollToBottomNow] = useReducer(
    (value: number) => value + 1,
    -1,
  );
  const mountedRef = useRef(true);
  const scrollToBottomRequestSeqRef = useRef(0);
  const currentRollbackScrollTargetRef = useRef<ManagerRollbackHistoryResetRequest>({
    sessionId,
    viewId: managerSession.currentViewId,
  });
  currentRollbackScrollTargetRef.current = {
    sessionId,
    viewId: managerSession.currentViewId,
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const requestManagerScrollToBottom = useCallback(() => {
    const requestSeq = ++scrollToBottomRequestSeqRef.current;
    const requestViewId = managerSession.currentViewId;

    void (async () => {
      try {
        await managerSession.refreshCurrentViewHistory();
      } catch (error) {
        console.warn('[ManagerSessionPanel] failed to refresh current view before scroll', error);
      }

      if (!mountedRef.current) return;
      if (requestSeq !== scrollToBottomRequestSeqRef.current) return;
      if (requestViewId !== managerSession.currentViewId) return;

      requestScrollToBottomNow();
    })();
  }, [managerSession]);

  const requestManagerScrollToBottomAfterHistoryReset = useCallback(
    (request: ManagerRollbackHistoryResetRequest) => {
      const currentTarget = currentRollbackScrollTargetRef.current;
      if (!mountedRef.current) return;
      if (!shouldApplyManagerRollbackScroll(request, currentTarget)) return;
      requestScrollToBottomNow();
    },
    [],
  );

  const {
    chatboxRef,
    session,
    project,
    workspace,
    handleSend,
    handleBeforeSend,
    handleStop,
    managerCompactPromptNode,
    btnType,
  } = useManagerChatbox({
    onSendSuccess: requestManagerScrollToBottom,
    sendPage: 'manager',
    sessionId,
  });
  const avatarColor =
    sessionAvatarColor || (session?.gatewayChannelId ? 'green' : globalAvatarColor);
  const customAvatar = sessionCustomAvatar || (session?.gatewayChannelId ? '' : globalCustomAvatar);
  const bindMainChatbox = useAddToChatControllerBinding(AddToChatTarget.Main);
  const { controller: chatboxController, handleControllerChange: handleChatboxControllerChange } =
    useQuickActionChatboxController(chatboxRef, bindMainChatbox);
  const roleName = sessionRoleName || session?.name || personalizationStore.roleName;

  const {
    resetKey: quickActionResetKey,
    handleExplore: handleQuickActionExplore,
    handleDirectSend: handleQuickActionSend,
    handlePromptSelect: handleQuickPromptSelect,
  } = useManagerQuickActions({ chatboxRef, controller: chatboxController, sessionId });

  const channelDisplay = useManagerChannelDisplay();
  const isActiveManagerSessionView = session?.id === managerSession.session?.id;
  const selectedChannel = isActiveManagerSessionView ? channelDisplay.selectedChannel : undefined;
  const selectedChannelAccountId = isActiveManagerSessionView
    ? channelDisplay.selectedChannelAccountId
    : undefined;
  const effectiveChannelStatus = isActiveManagerSessionView
    ? channelDisplay.effectiveChannelStatus
    : undefined;
  const channelFixStatus = isActiveManagerSessionView ? channelDisplay.channelFixStatus : undefined;
  const channelRuntimeState = isActiveManagerSessionView
    ? channelDisplay.channelRuntimeState
    : undefined;
  const showFixBar = !!selectedChannel && !!channelFixStatus;
  const channelNeedsPairing = channelRuntimeState?.needsPairing === true;
  const sessionTurnCount = session?.chatTurns.length ?? 0;
  const sessionHistoryReady = managerSession.currentViewHasLoaded;
  const hasNoChannelTurns = !!selectedChannel && sessionTurnCount === 0;
  const hasUserInput = managerSession.currentViewChatTurns.some(
    turn => turn.userMessageType === 'input' && turn.userMessage !== null,
  );
  const isNewManagerExperienceEligible =
    !selectedChannel && sessionHistoryReady && !session?.archived && !hasUserInput;
  const showNewManagerExperience = isNewManagerExperienceEligible;
  if (showNewManagerExperience) {
    newManagerExperienceSessionIdsRef.current.add(sessionId);
  }
  const showLegacyGreeting = !newManagerExperienceSessionIdsRef.current.has(sessionId);

  const {
    locateInFeed: locateManagerFeedTarget,
    scrollRequest: managerScrollRequest,
    routeLocateFailed,
  } = useManagerFeedLocate({
    managerSession,
    session,
    sessionId,
    routeMessageId: messageId,
  });
  const feedLocateTransaction = managerSession.feedLocateTransaction;
  const hasActiveManagerFeedLocate =
    feedLocateTransaction?.surface === 'main' &&
    feedLocateTransaction.sessionId === sessionId &&
    (feedLocateTransaction.channelId ?? null) ===
      (managerSession.selectedGatewayChannelId ?? null);
  const managerInitialNavigation = useMemo<InitialNavigationIntent>(
    () => ({
      viewKey: managerSession.currentViewId,
      mode:
        !routeLocateFailed && (hasActiveManagerFeedLocate || messageId != null)
          ? 'locate'
          : 'resume',
    }),
    [
      hasActiveManagerFeedLocate,
      managerSession.currentViewId,
      messageId,
      routeLocateFailed,
    ],
  );
  const handleLocateFeedSearchOccurrence = useCallback(
    (context: FeedSearchOccurrenceContext) =>
      locateManagerFeedTarget(
        createManagerSearchLocateTarget(context.result.msgId, {
          searchMatch: {
            messageId: context.result.msgId,
            role: context.result.role,
            query: context.query,
            occurrenceIndex: context.occurrenceIndex,
          },
        }),
      ),
    [locateManagerFeedTarget],
  );

  const fileToolActions = useMemo(
    () => ({
      onFileClick: (filePath: string) => {
        // Manager 窗口里没有注册当前 workspace 的 editor services，
        // 必须走 standalone 编辑器（与 ReadTool / useManagerOpenEditorFile 同一条链路），
        // 否则 appController.activeProject 为空时点击会静默失败、文件打不开。
        void openFileIntent({
          workspaceId: STANDALONE_WORKSPACE_ID,
          filePath,
          fileTreeVisible: false,
        });
      },
      onRevealFile: (filePath: string) => ipcService.fileExplorer.revealInFinder(filePath),
      revealIcon: <Folder2Icon size={12} />,
      revealTooltip: t`Reveal in File Manager`,
    }),
    [],
  );

  // Manager 窗口里没有注册当前 workspace 的 editor services，
  // ReadTool 等会调用 `workspace.layout.openFileEditorTab`，必须把它重定向到
  // manager 内置的 standalone 编辑器（与 useManagerOpenEditorFile 同一条链路）。
  const messageWorkspace = useMemo(() => {
    if (!workspace) return workspace;
    const layoutView = Object.create(workspace.layout) as typeof workspace.layout;
    layoutView.openFileEditorTab = async (
      filePath: string,
      lineNumber?: number,
      lineNumberEnd?: number,
    ) => {
      await openFileIntent({
        workspaceId: STANDALONE_WORKSPACE_ID,
        filePath,
        lineNumber,
        lineNumberEnd,
        fileTreeVisible: false,
      });
    };
    const view = Object.create(workspace) as typeof workspace;
    Object.defineProperty(view, 'layout', {
      configurable: true,
      enumerable: true,
      get: () => layoutView,
    });
    return view;
  }, [workspace]);

  const openChannelSetup = useCallback(
    (channelType: ConfigurableChannelType, managerSessionId?: string) => {
      void (async () => {
        if (onOpenChannelSetup) {
          onOpenChannelSetup(channelType, managerSessionId);
          return;
        }
        await appController.openManagerChannelSetup(channelType, managerSessionId);
      })().catch(error => appViewModel.showErrorToast(t`Failed to update channel status`, error));
    },
    [appController, appViewModel, onOpenChannelSetup],
  );

  // "修复它" — reconnect credentials for attention states, restart transient disconnects.
  const handleFixChannel = useCallback(() => {
    const channelType = selectedChannel?.channelType;
    if (!channelType || !isConfigurableChannelType(channelType)) {
      return;
    }
    const managerSessionId = selectedChannel.sessionId ?? managerSession.session?.id;
    if (!managerSessionId) return;

    const fixAction = getManagerChannelFixAction(channelFixStatus);
    if (fixAction === 'setup') {
      openChannelSetup(channelType, managerSessionId);
      return;
    }
    if (fixAction !== 'repair') return;

    void ipcService.gateway
      .repairChannel(channelType, managerSessionId, selectedChannelAccountId)
      .then(() => appController.gateway.refresh())
      .catch(error => appViewModel.showErrorToast(t`Failed to repair channel`, error));
  }, [
    appController.gateway,
    appViewModel,
    channelFixStatus,
    managerSession.session?.id,
    openChannelSetup,
    selectedChannel,
    selectedChannelAccountId,
  ]);

  // Open channel-setup panel (for first-time pairing / ChannelEmptyGuide).
  const handleSetupChannel = useCallback(() => {
    const channelType = selectedChannel?.channelType;
    if (!channelType || !isConfigurableChannelType(channelType)) {
      return;
    }
    const managerSessionId = selectedChannel.sessionId ?? managerSession.session?.id;
    openChannelSetup(channelType, managerSessionId);
  }, [managerSession.session?.id, openChannelSetup, selectedChannel]);

  // Right panel: embedded uses appViewModel; task uses local prop from parent
  const showEmbedded = appViewModel.activeRightPanel === 'embedded';
  const showTask = rightPanel === 'task';
  const showTopicPanel = topicStore.replyPanelMessage !== null;
  const effectiveShowTopicPanel = !disableRightPanel && showTopicPanel;
  const renderedSearchPanel =
    typeof searchPanel === 'function'
      ? searchPanel({ onLocateInFeed: locateManagerFeedTarget })
      : searchPanel;
  const showRightPanel =
    !disableRightPanel &&
    (showEmbedded || showTask || effectiveShowTopicPanel || !!renderedSearchPanel);
  // 右侧面板种类：不同种类各自记忆分栏宽度/放大态，并据此区分 Allotment key 强制重挂，
  // 避免话题/任务面板复用同一实例时退回 preferredSize 而丢失记忆宽度。
  // 话题/embedded 还要带上各自的会话 id，保证不同话题/任务各自记忆，互不共享。
  const rightPanelKind =
    topicStore.activeTab === 'task' || showTask
      ? 'task'
      : effectiveShowTopicPanel
        ? `topic:${topicStore.replyPanelMessage?.topicSessionId ?? ''}`
        : showEmbedded
          ? `embedded:${appController.managerSession.embeddedSessionPane.selectedSessionId ?? ''}`
          : 'default';
  // 记忆 key 同时带上当前 manager 的 sessionId，保证 Allotment 重挂 / 放大态重载
  // 在「切换 manager」时也会触发，不同 manager 各自记忆，互不共享。
  const rightPanelMemoKey = `${sessionId}::${rightPanelKind}`;
  // 单栏信息流没有需要按 Manager 恢复的分栏状态，保持同一个 Allotment 实例可避免
  // sessionId 变化时经历一次未布局的左对齐帧。只有右栏实际可见时才按记忆 key 重挂。
  const allotmentKey = showRightPanel ? rightPanelMemoKey : 'manager-single-pane';
  const topicPanelKind = effectiveShowTopicPanel ? rightPanelKind : null;
  const [rememberedTopicPanelEnlarged, setRememberedTopicPanelEnlarged] = useState(
    () =>
      topicPanelKind !== null && managerSession.getTopicPanelEnlarged(sessionId, topicPanelKind),
  );
  const isTopicPanelEnlarged = topicPanelKind !== null && rememberedTopicPanelEnlarged;
  const toggleTopicPanelEnlarged = useCallback(() => {
    if (topicPanelKind === null) return;
    setRememberedTopicPanelEnlarged(prev => {
      const next = !prev;
      managerSession.setTopicPanelEnlarged(sessionId, topicPanelKind, next);
      return next;
    });
  }, [managerSession, sessionId, topicPanelKind]);
  // manager 或话题切换时，载入对应话题回复面板的放大状态。
  const prevRightPanelMemoKeyRef = useRef(rightPanelMemoKey);
  useEffect(() => {
    if (prevRightPanelMemoKeyRef.current !== rightPanelMemoKey) {
      prevRightPanelMemoKeyRef.current = rightPanelMemoKey;
      setRememberedTopicPanelEnlarged(
        topicPanelKind !== null && managerSession.getTopicPanelEnlarged(sessionId, topicPanelKind),
      );
    }
  }, [rightPanelMemoKey, sessionId, managerSession, topicPanelKind]);
  // 话题回复面板关闭时复位放大状态。
  useEffect(() => {
    if ((!showRightPanel || topicPanelKind === null) && rememberedTopicPanelEnlarged) {
      setRememberedTopicPanelEnlarged(false);
      if (topicPanelKind !== null) {
        managerSession.setTopicPanelEnlarged(sessionId, topicPanelKind, false);
      }
    }
  }, [showRightPanel, rememberedTopicPanelEnlarged, managerSession, sessionId, topicPanelKind]);
  const prevRightPanelEnlargedRef = useRef(isTopicPanelEnlarged);
  useEffect(() => {
    const wasEnlarged = prevRightPanelEnlargedRef.current;
    prevRightPanelEnlargedRef.current = isTopicPanelEnlarged;
    if (!wasEnlarged && isTopicPanelEnlarged) {
      autoClosedRef.current = false;
      prevWidthRef.current = null;
      onSummaryOpenChange?.(false);
    }
  }, [isTopicPanelEnlarged, onSummaryOpenChange]);
  // Manager 概览浮层：open 且有内容（或用户主动点开）时才实际渲染，避免空态占位。
  const showManagerSummaryInFeed = summaryOpen && summaryRenderWhenOpen;
  const summaryPage = showTask
    ? 'task'
    : effectiveShowTopicPanel
      ? 'reply'
      : showEmbedded
        ? 'task'
        : 'manager';
  // 概览浮层只在会话 tab 渲染；activeTab 变化时需重新挂 observer 测量当前会话容器。
  const conversationActiveTab = topicStore.activeTab;
  // 测量会话区域在视口中的位置/尺寸，供概览浮层 fixed 定位与形态判断使用。
  // 用 fixed 定位脱离文档流，信息流宽度完全不受概览影响。
  const conversationAreaRef = useRef<HTMLDivElement>(null);
  // 整个主区域（信息流 + 右侧 task/话题面板）容器，用于在右侧面板打开时把概览浮层定位到面板上方。
  const mainAreaRef = useRef<HTMLDivElement>(null);
  // 宽度自动开关概览：记录上一次宽度、当前 summaryOpen、以及是否因变窄而自动收起（用于拉大后自动恢复）。
  const prevWidthRef = useRef<number | null>(null);
  const summaryOpenRef = useRef(summaryOpen);
  summaryOpenRef.current = summaryOpen;
  const prevSummaryOpenRef = useRef(summaryOpen);
  const [allowNarrowFloatingSummary, setAllowNarrowFloatingSummary] = useState(false);
  const autoClosedRef = useRef(false);
  const summaryPanelRightRef = useRef<number | null>(null);
  const [summaryAnchor, setSummaryAnchor] = useState<SummaryAnchor | null>(null);
  const summaryPresentationMode = getSummaryPresentationMode({
    showManagerSummaryInFeed,
    showRightPanel,
    summaryAnchor,
    allowNarrowFloatingSummary,
  });
  useEffect(() => {
    if (summaryPresentationMode !== 'floating-overlay') return;

    const handleDocumentPointerDown = (event: PointerEvent) => {
      const clickedInsideSummary = event
        .composedPath()
        .some(
          target =>
            target instanceof Element &&
            target.matches('[data-manager-summary-panel], [data-manager-summary-toggle]'),
        );
      if (clickedInsideSummary) return;
      onSummaryOpenChange?.(false);
    };

    document.addEventListener('pointerdown', handleDocumentPointerDown, true);
    return () => document.removeEventListener('pointerdown', handleDocumentPointerDown, true);
  }, [summaryPresentationMode, onSummaryOpenChange]);
  const [summaryDetailSection, setSummaryDetailSection] = useState<
    'progress' | 'projects' | 'deliverables' | null
  >(null);
  const [summaryPanelHeight, setSummaryPanelHeight] = useState<number | null>(null);
  const [summaryCollapsedSections, setSummaryCollapsedSections] = useState<Set<string>>(
    () => new Set(),
  );
  const handledSummaryDetailResetKeyRef = useRef(resetSummaryDetailKey);
  const handledSummaryStateResetKeyRef = useRef(resetSummaryStateKey);
  const summaryDetailOpen = summaryDetailSection !== null;
  const deferSummaryAnchorMeasurement = model?.isLayoutAnimating ?? false;

  useEffect(() => {
    const wasOpen = prevSummaryOpenRef.current;
    prevSummaryOpenRef.current = summaryOpen;

    if (!summaryOpen) {
      setAllowNarrowFloatingSummary(false);
      return;
    }
    if (!wasOpen && summaryOpen) {
      setAllowNarrowFloatingSummary(true);
    }
  }, [summaryOpen]);

  useEffect(() => {
    if (!summaryOpen) {
      summaryPanelRightRef.current = null;
    }
  }, [summaryOpen]);

  useEffect(() => {
    if (handledSummaryDetailResetKeyRef.current === resetSummaryDetailKey) return;
    handledSummaryDetailResetKeyRef.current = resetSummaryDetailKey;
    setSummaryDetailSection(null);
    setSummaryPanelHeight(null);
  }, [resetSummaryDetailKey]);

  useEffect(() => {
    if (handledSummaryStateResetKeyRef.current === resetSummaryStateKey) return;
    handledSummaryStateResetKeyRef.current = resetSummaryStateKey;
    setSummaryDetailSection(null);
    setSummaryPanelHeight(null);
    setSummaryCollapsedSections(new Set());
  }, [resetSummaryStateKey]);

  const updateSummaryAnchor = useCallback(() => {
    const el = conversationAreaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const currentWidth = rect.width;

    // 宽度自动开关：变窄到阈值以下自动隐藏覆层；拉大回阈值以上，仅当之前是自动隐藏的才自动恢复。
    // task / 话题 / embedded / search 等右侧面板展示时，不再随宽度自动调整 summary 显隐，
    // 保持用户当前的显隐状态不变。
    if (onSummaryOpenChange && !showRightPanel) {
      if (prevWidthRef.current === null) {
        if (currentWidth < SUMMARY_INLINE_MIN_WIDTH && summaryOpenRef.current) {
          autoClosedRef.current = true;
          onSummaryOpenChange(false);
        }
      } else {
        const wasWide = prevWidthRef.current >= SUMMARY_INLINE_MIN_WIDTH;
        const isWideNow = currentWidth >= SUMMARY_INLINE_MIN_WIDTH;
        if (wasWide && !isWideNow) {
          if (summaryOpenRef.current) {
            autoClosedRef.current = true;
            onSummaryOpenChange(false);
          } else {
            autoClosedRef.current = false;
          }
        } else if (!wasWide && isWideNow && !isTopicPanelEnlarged) {
          if (autoClosedRef.current) {
            onSummaryOpenChange(true);
          }
          autoClosedRef.current = false;
        }
      }
      prevWidthRef.current = currentWidth;
    } else {
      // 跳过自动开关时仍同步宽度记录，避免右侧面板关闭后产生误判的宽度跳变。
      prevWidthRef.current = currentWidth;
    }

    const summaryToggleRect = Array.from(
      document.querySelectorAll<HTMLElement>('[data-manager-summary-toggle]'),
    )
      .map(element => element.getBoundingClientRect())
      .find(toggleRect => toggleRect.width > 0 && toggleRect.height > 0);
    const mainRight = mainAreaRef.current?.getBoundingClientRect().right ?? rect.right;
    setSummaryAnchor({
      left: rect.left,
      top: summaryToggleRect ? summaryToggleRect.bottom + 8 : Math.max(rect.top, 48),
      containerTop: rect.top,
      width: rect.width,
      height: rect.height,
      mainRight,
    });
    if (!showRightPanel) {
      summaryPanelRightRef.current = mainRight - 16;
    }
  }, [isTopicPanelEnlarged, onSummaryOpenChange, showRightPanel]);
  const scheduleSummaryAnchorMeasurement = useDeferredMeasurement({
    defer: deferSummaryAnchorMeasurement,
    measure: updateSummaryAnchor,
  });

  useEffect(() => {
    const el = conversationAreaRef.current;
    if (!el) return;
    const observer = new ResizeObserver(scheduleSummaryAnchorMeasurement);
    observer.observe(el);
    if (mainAreaRef.current) observer.observe(mainAreaRef.current);
    window.addEventListener('resize', scheduleSummaryAnchorMeasurement);
    scheduleSummaryAnchorMeasurement();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', scheduleSummaryAnchorMeasurement);
    };
  }, [
    conversationActiveTab,
    showRightPanel,
    showEmbedded,
    showTask,
    effectiveShowTopicPanel,
    renderedSearchPanel,
    isTopicPanelEnlarged,
    scheduleSummaryAnchorMeasurement,
  ]);
  const embeddedPane = appController.managerSession.embeddedSessionPane;
  const embeddedProject = embeddedPane.resolvedProject;
  const embeddedWorkspace = embeddedPane.resolvedWorkspace;
  const embeddedSession =
    embeddedPane.resolvedSession ??
    (() => {
      if (!embeddedPane.selectedSessionId) return undefined;
      const s = appController.allSessions.find(x => x.id === embeddedPane.selectedSessionId);
      return s;
    })();
  const effectiveEmbeddedProject =
    embeddedProject ??
    (embeddedSession
      ? [...appController.projects,].find(p =>
          p.findSessionById(embeddedSession.id),
        )
      : undefined);
  const effectiveEmbeddedWorkspace =
    embeddedWorkspace ??
    (embeddedSession
      ? [...appController.projects,]
          .flatMap(p => p.workspaces)
          .find(w => w.findSessionById(embeddedSession.id))
      : undefined);

  const handleCloseEmbedded = useCallback(() => {
    embeddedPane.close();
    topicStore.clearReplyPanelRestore();
    if (appViewModel.activeRightPanel === 'embedded') {
      appViewModel.setActiveRightPanel(null, { persist: false });
    }
  }, [embeddedPane]);

  // Auto-close embedded panel when session becomes unavailable
  useEffect(() => {
    if (appViewModel.activeRightPanel !== 'embedded') return;
    if (embeddedSession) return;
    embeddedPane.close();
    appViewModel.setActiveRightPanel(appController.getInitialActiveRightPanel(), {
      persist: false,
    });
  }, [embeddedPane, embeddedSession]);

  useEffect(() => {
    // 进入该 session 时恢复之前记忆的话题状态（会话 tab + 回复面板）；
    // 离开时记录当前话题状态并关闭回复面板（保持切换时清场的既有行为）。
    managerSession.restoreTopicState(sessionId);
    return () => {
      managerSession.captureTopicState(sessionId);
    };
  }, [sessionId, managerSession]);

  const tabBar = (
    <ManagerChatTabs
      sessionId={sessionId}
      session={session ?? undefined}
      project={project ?? undefined}
      workspace={workspace ?? undefined}
      trailing={chatTabsTrailing}
    />
  );

  const renderConversation = () => {
    const activeTab = topicStore.activeTab;

    if (activeTab === 'artifacts' && session && project && workspace) {
      return (
        <div className='flex flex-1 min-h-0 min-w-0 flex-col'>
          <ArtifactsTab
            sessionId={sessionId}
            session={session}
            project={project}
            workspace={workspace}
          />
        </div>
      );
    }

    if (activeTab === 'task') {
      return (
        <div className='flex flex-1 min-h-0 min-w-0 flex-col'>
          <TaskTab sessionId={sessionId} />
        </div>
      );
    }

    if (session && project && workspace && messageWorkspace) {
      // Factory so wide+summary can override footerClassName to remove mx-auto centering
      const makeConversationSurface = (footerCls: string) => (
        <SessionConversationSurface
          session={session}
          project={project}
          workspace={workspace}
          messageProject={effectiveEmbeddedProject}
          messageWorkspace={messageWorkspace}
          fileToolActions={fileToolActions}
          chatboxRef={chatboxRef}
          onChatboxControllerChange={handleChatboxControllerChange}
          onSend={handleSend}
          onBeforeSend={handleBeforeSend}
          onStop={handleStop}
          btnType={btnType}
          chatboxData={managerChatboxData}
          cacheKey={`manager-session-${sessionId}`}
          placeholder={t`What would you like Verdent to work on? Use @ to add context.`}
          managerMode
          managerSession={managerSession}
          sessionRoleName={sessionRoleName}
          sessionAvatarColor={sessionAvatarColor}
          sessionCustomAvatar={sessionCustomAvatar}
          telemetryPage='manager'
          scrollerId={SCROLLER_ID}
          managerFeedLocateRequest={managerScrollRequest}
          managerInitialNavigation={managerInitialNavigation}
          onLocateFeedSearchOccurrence={handleLocateFeedSearchOccurrence}
          managerScrollToBottomRequestKey={scrollToBottomRequestKey}
          onScrollToBottomIntent={requestManagerScrollToBottom}
          onManagerRollbackHistoryReset={requestManagerScrollToBottomAfterHistoryReset}
          leadingMessageListContent={
            !selectedChannel ? (
              managerSession.currentViewHasLoaded &&
              !showNewManagerExperience &&
              (showLegacyGreeting ? (
                <ManagerBuiltinGreeting
                  roleName={roleName}
                  avatarColor={avatarColor}
                  customAvatar={customAvatar}
                  showExamplesHint={false}
                />
              ) : null)
            ) : hasNoChannelTurns ? (
              <ChannelEmptyGuide
                channelType={selectedChannel.channelType}
                needsPairing={channelNeedsPairing}
                pairingBotLink={channelRuntimeState?.pairingBotLink}
                onSetup={channelNeedsPairing ? handleSetupChannel : undefined}
              />
            ) : undefined
          }
          hideChatbox={selectedChannel?.isPlaceholder === true || session.archived}
          chatboxReplacement={
            session.archived ? (
              <ArchivedSessionPanel
                onUnarchive={() => ipcService.sessions.setArchived(session.id, false)}
              />
            ) : undefined
          }
          className={clsx(
            'flex flex-1 min-h-0 min-w-0 flex-col',
            showNewManagerExperience && 'justify-start overflow-y-auto',
          )}
          bodyClassName={clsx(
            'min-h-0 min-w-0 relative w-full',
            showNewManagerExperience ? 'hidden' : 'flex-1',
          )}
          footerClassName={clsx(
            'max-w-[832px] p-4 mx-auto w-full',
            showNewManagerExperience ? 'pt-[128px] pb-10' : 'pt-0',
          )}
          messageListTrailingContent={undefined}
          messageListTrailingContentKey={null}
          footerContentBeforeChatbox={
            <>
              {showNewManagerExperience ? (
                <div className='mb-8'>
                  <ManagerSessionBranding
                    visible
                    roleName={roleName}
                    avatarColor={avatarColor as AvatarColor | 'custom'}
                    customAvatar={customAvatar}
                  />
                </div>
              ) : null}
              {managerCompactPromptNode}
              {showFixBar && channelFixStatus ? (
                <div className='mb-[6px]'>
                  <ChannelFixBar
                    status={channelFixStatus}
                    onFix={
                      selectedChannel && isConfigurableChannelType(selectedChannel.channelType)
                        ? handleFixChannel
                        : undefined
                    }
                  />
                </div>
              ) : null}
              <PendingRepliesBanner session={session} />
            </>
          }
          footerContentAfterChatbox={
            showNewManagerExperience && managerSession.currentViewHasLoaded ? (
              <NewTaskQuickActions
                actions={QUICK_ACTIONS_DEMO}
                scope='manager'
                telemetryContext={{
                  from: 'manager',
                  page: 'manager',
                  position: 'below_input',
                }}
                className='mt-7 w-full'
                resetKey={quickActionResetKey}
                onExplore={handleQuickActionExplore}
                onPromptSelect={handleQuickPromptSelect}
                onDirectSend={handleQuickActionSend}
              />
            ) : null
          }
          hideChatQuickActions={showNewManagerExperience}
          chatboxAppearance={showNewManagerExperience ? 'landing' : undefined}
        />
      );

      // 概览浮层贴右缘悬浮，不占信息流宽度。
      // 统一使用 portal + fixed，确保默认状态与打开右侧面板时共用同一视口锚点。
      const summaryCardStyle =
        'bg-background-deck-overlay-modal-v2 border-[0.5px] border-border-clear-10-6-v2 rounded-[16px] shadow-[0_4px_8px_0_rgba(13,13,13,0.04)]';
      const summaryContainerClass = `shrink-0 min-h-0 ${summaryCardStyle}`;
      const makeSummaryPanel = (containerClass: string) => (
        <ManagerSummaryPanel
          compact
          page={summaryPage}
          containerClass={containerClass}
          onDetailOpenChange={open => {
            if (!open) {
              setSummaryDetailSection(null);
            }
          }}
          detailSection={summaryDetailSection}
          onDetailSectionChange={section => {
            setSummaryDetailSection(section);
          }}
          collapsedSections={summaryCollapsedSections}
          onCollapsedSectionsChange={setSummaryCollapsedSections}
          hideWhenEmpty={summaryHideWhenEmpty}
          onEmptyStateChange={onSummaryEmptyChange}
          fixedHeight={summaryPanelHeight}
          onHeightCapture={setSummaryPanelHeight}
        />
      );
      const closeSummary = () => onSummaryOpenChange?.(false);
      const summaryPanelNode =
        summaryPresentationMode === 'floating-overlay'
          ? makeSummaryPanel(summaryContainerClass)
          : null;

      let summaryOverlay: ReactNode = null;
      let inlineSummaryOverlay: ReactNode = null;
      if (summaryPanelNode) {
        if (summaryAnchor) {
          // 沿用浮层打开时的右边界，避免切换任务时随详情区移动。
          const { left, top, height, mainRight } = summaryAnchor;
          const gutter = 16;
          const panelRight = summaryPanelRightRef.current ?? mainRight - gutter;
          const panelLeft = Math.max(left + gutter, panelRight - SUMMARY_PANEL_WIDTH);
          summaryOverlay = createPortal(
            <>
              <div
                className='fixed z-[55]'
                style={{ left, top, width: mainRight - left, height }}
                onClick={closeSummary}
                aria-hidden='true'
              />
              <div
                className='fixed z-[56]'
                style={{
                  left: panelLeft,
                  top,
                  width: SUMMARY_PANEL_WIDTH,
                  maxHeight: Math.max(height - 40, 0),
                }}
              >
                <div className='flex max-h-full flex-col min-h-0 h-fit'>{summaryPanelNode}</div>
              </div>
            </>,
            document.body,
          );
        } else {
          // 无右侧面板：会话容器内 absolute 贴右缘，跟随布局无延迟。
          inlineSummaryOverlay = (
            <SummaryInlineOverlay onClose={closeSummary}>{summaryPanelNode}</SummaryInlineOverlay>
          );
        }
      }

      // 概览处于 open 但因空态未实际渲染时，挂一个隐藏探针实例上报空/非空状态，
      // 供外层在内容出现后自动展示；不占布局空间，避免空态占位。
      const summaryEmptinessProbe =
        summaryOpen && !showManagerSummaryInFeed ? (
          <div className='hidden' aria-hidden='true'>
            {makeSummaryPanel('')}
          </div>
        ) : null;

      return (
        <div ref={conversationAreaRef} className='relative flex flex-1 min-h-0 min-w-0 flex-row'>
          {summaryEmptinessProbe}
          <div className='relative z-10 flex flex-1 min-h-0 min-w-0 flex-col'>
            {makeConversationSurface('max-w-[832px] mx-auto min-w-0 px-4 w-full')}
            {inlineSummaryOverlay}
          </div>
          {summaryPresentationMode === 'inline-dock' ? (
            <SummaryDockTransition
              dockKey={`${sessionId}:${summaryPage}`}
              paddingTop={
                summaryAnchor ? Math.max(summaryAnchor.top - summaryAnchor.containerTop, 0) : 12
              }
            >
              {makeSummaryPanel(`min-h-0 h-fit max-h-full ${summaryCardStyle}`)}
            </SummaryDockTransition>
          ) : null}
          {summaryOverlay}
        </div>
      );
    }

    if (project && workspace) {
      return <ManagerSessionLoadingFallback />;
    }

    return <div className='flex-1' />;
  };

  const topicSessionId = topicStore.replyPanelMessage?.topicSessionId;
  const topicSession = topicSessionId ? workspace?.findSessionById(topicSessionId) : undefined;

  // Pending bindings created by "Also send to conversation". Each entry maps a
  // topic-session turn (identified first by a starting index, then by its
  // stable clientTurnKey once visible) to a display-only turn on the main
  // session, so we can mirror the agent's streaming response into the main
  // conversation without triggering any agent execution locally.
  const mirrorBindingsRef = useRef<
    Array<{
      mainSessionId: string;
      topicSessionId: string;
      displayKey: string;
      startIndex: number;
      topicClientTurnKey: string | null;
      resolvedUserMessageId: number | null;
      persisted: boolean;
    }>
  >([]);

  // When reply panel closes, record current turn count as snapshot for notification tracking
  useEffect(() => {
    return reaction(
      () => topicStore.replyPanelMessage,
      (current, prev) => {
        if (prev !== null && current === null) {
          const snapshot = getReplyMessageCount(session, prev);
          topicStore.addPendingReplyNotification({
            quotedMessage: prev,
            snapshotTurnCount: snapshot,
          });
        }
      },
    );
  }, [session]);

  const {
    chatboxRef: topicChatboxRef,
    btnType: topicBtnType,
    handleStop: handleTopicStop,
  } = useManagerChatbox({ sendPage: 'reply', sessionId: topicSessionId });
  const bindReplyChatbox = useAddToChatControllerBinding(AddToChatTarget.Reply);

  const getTopicSendSnapshot = useCallback(
    () =>
      buildReplyThreadSendSnapshot({
        replyMessage: topicStore.replyPanelMessage,
        quotedReplyMessage: topicStore.replyPanelQuotedMessage,
        alsoSendToConversation: false,
      }),
    [],
  );

  const handleTopicSend = useCallback<
    (data: ChatboxSendData, source: ChatboxSendSource) => Promise<boolean>
  >(
    async (data, source) => {
      try {
        const { message, attachedImages } = data;
        if (!message.content.length) return true;

        // parentMsgId mode: route through the main session handleSend with metadata.
        // The send-time snapshot is authoritative; the live reply panel is only
        // used to reject drift after an async gap.
        const replyMsg = topicStore.replyPanelMessage;
        const sendSnapshot = data.sendSnapshot;
        const sendMetadata = buildReplyThreadSendMetadata({
          dataMetadata: data.metadata,
          replyMessage: replyMsg,
          alsoSendToConversation: sendSnapshot?.alsoSendToChat ?? false,
        });
        if (sendMetadata?.ok === false) {
          appViewModel.showErrorToast(t`Message wasn’t sent`, new Error(sendMetadata.reason));
          return false;
        }
        if (sendMetadata?.ok === true) {
          const resolvedParentMsgId = sendMetadata.metadata.parentMsgId;
          if (resolvedParentMsgId == null) return false;
          // The inline quoted bubble belongs to the send gesture, so use the
          // Chatbox snapshot instead of the live TopicStore value. The live
          // value may already point at a different reply panel after awaits.
          const snapshotReplyTo = sendSnapshot?.replyTo;
          const enrichedMessage =
            !message.reply_to && snapshotReplyTo
              ? {
                  ...message,
                  reply_to: snapshotReplyTo,
                }
              : message;
          const enrichedData: ChatboxSendData = {
            ...data,
            message: enrichedMessage,
            metadata: sendMetadata.metadata,
          };
          // Mirror MessageReplyPanel.handleSendMessage: enqueue an optimistic
          // bubble into TopicStore keyed by `parent:<id>` so the user sees their
          // message in the thread immediately while the agent is still running
          // (the queued message is intentionally hidden from the main feed by
          // messageQueueVisibility, so the thread is the only place it can show).
          const optimisticText = message.content
            .flatMap(b =>
              b.content
                .filter(n => n.type === 'text')
                .map(n => (n as { text?: string }).text ?? ''),
            )
            .join('');
          if (optimisticText) {
            const optimisticKey =
              sendMetadata.metadata.parentMsgKind === 'task'
                ? `parent:${resolvedParentMsgId}:task`
                : sendMetadata.metadata.parentAssistantMsgId != null
                  ? `parent:${resolvedParentMsgId}:msg:${sendMetadata.metadata.parentAssistantMsgId}`
                  : `parent:${resolvedParentMsgId}`;
            topicStore.addOptimisticMessage(optimisticKey, {
              id: `optimistic-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              text: optimisticText,
            });
          }
          // Clear the in-thread quoted reply target so the next message in the
          // panel doesn't keep referencing the previously replied-to bubble.
          topicStore.clearReplyPanelQuotedMessage();
          // First reply in a (non-task) thread: generate and persist a short
          // title for the Reply Thread header / summary Recent Progress list.
          // The backend is idempotent (reuses an existing title), so it is safe
          // to trigger on every send; the generating flag drives the header
          // Loading state and prevents overlapping calls.
          const titleIdentity =
            sendMetadata.metadata.parentMsgKind !== 'task'
              ? {
                  parentMsgId: resolvedParentMsgId,
                  ...(sendMetadata.metadata.parentAssistantMsgId != null
                    ? { parentAssistantMsgId: sendMetadata.metadata.parentAssistantMsgId }
                    : {}),
                }
              : null;
          if (
            session &&
            sendMetadata.metadata.parentMsgKind !== 'task' &&
            optimisticText &&
            titleIdentity != null &&
            !topicStore.getThreadTitle(titleIdentity) &&
            !topicStore.isThreadTitleGenerating(titleIdentity)
          ) {
            const targetSessionId = session.id;
            const titleParentMsgId = resolvedParentMsgId;
            const modelOptions = appController.user.getConfiguredModelOptions(
              managerChatboxData.agentModel,
            );
            topicStore.setThreadTitleGenerating(titleIdentity, true);
            void ipcService.sessions
              .generateThreadTitle(
                targetSessionId,
                titleParentMsgId,
                optimisticText,
                {
                  ...(sendMetadata.metadata.parentAssistantMsgId != null
                    ? { parentAssistantMsgId: sendMetadata.metadata.parentAssistantMsgId }
                    : {}),
                },
                modelOptions,
              )
              .then(title => topicStore.setThreadTitle(titleIdentity, title ?? undefined))
              .catch(() => {})
              .finally(() => topicStore.setThreadTitleGenerating(titleIdentity, false));
          }
          return handleSend(enrichedData, source, {
            skipSendSuccess: true,
            page: 'reply',
            alsoSendToChat: sendSnapshot?.alsoSendToChat ? 1 : 0,
            isQuoteSend: snapshotReplyTo ? 1 : 0,
          });
        }

        if (!topicSession) return false;

        const snapshotReplyTo = data.sendSnapshot?.replyTo;
        const shouldMirrorToMainFeed = data.sendSnapshot?.alsoSendToChat === true;
        const managerMessage = {
          ...message,
          mode: 'manager' as const,
          ...(snapshotReplyTo && !message.reply_to
            ? {
                reply_to: snapshotReplyTo,
              }
            : {}),
        };

        // Determine the stable topicClientTurnKey before launching the send.
        // sendMessage synchronously calls insertOptimisticUserMessage which
        // sets optimisticClientTurnKey immediately — read it right after the
        // call so we can bind the mirror without relying on a startIndex scan.
        let resolvedTopicTurnKey: string | null = null;

        const shouldQueueTopicMessage =
          topicSession.status === 'running' ||
          topicSession.lastTurn?.wip === true ||
          source === 'queue';

        if (isNewCommandMessage(managerMessage) && shouldQueueTopicMessage) {
          appViewModel.showErrorToast(
            t`Cannot start a new chat`,
            new Error(
              t`This reply is still in progress. Stop it before starting a new conversation.`,
            ),
          );
          return false;
        }

        if (shouldQueueTopicMessage) {
          // Show the queued user message in the reply panel immediately while
          // the agent is still running. Without this, the message would only
          // appear after the queue flushes and the real user-message event
          // comes back from the backend, which makes the UI feel stuck.
          const optimisticText = messageSerializer.userMessageToText(managerMessage).trim();
          if (optimisticText) {
            topicStore.addOptimisticMessage(topicSession.id, {
              id: `optimistic-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              text: optimisticText,
            });
          }

          // Register the mirror display turn before the async add so we can
          // roll it back synchronously if the add fails.
          let queueDisplayKey: string | undefined;
          if (shouldMirrorToMainFeed && session) {
            const mainMessage =
              snapshotReplyTo && !data.message.reply_to
                ? {
                    ...data.message,
                    reply_to: {
                      message_id: snapshotReplyTo.message_id,
                      author: snapshotReplyTo.author,
                      text: snapshotReplyTo.text,
                    },
                  }
                : data.message;

            const messageWithImages =
              attachedImages.length > 0
                ? {
                    ...mainMessage,
                    content: [
                      ...mainMessage.content,
                      {
                        type: 'paragraph' as const,
                        content: attachedImages
                          .filter(img => img.urlPath || img.file)
                          .map(img => ({
                            type: 'img' as const,
                            path: img.urlPath ?? (img.file ? URL.createObjectURL(img.file) : ''),
                            alt: img.name,
                            size: img.size,
                            mimeType: img.type,
                          })),
                      },
                    ],
                  }
                : mainMessage;

            queueDisplayKey = session.appendDisplayUserMessage(messageWithImages, Date.now());
            mirrorBindingsRef.current.push({
              mainSessionId: session.id,
              topicSessionId: topicSession.id,
              displayKey: queueDisplayKey,
              startIndex: topicSession.chatTurns.length,
              topicClientTurnKey: null,
              resolvedUserMessageId: null,
              persisted: false,
            });
          }

          try {
            await topicSession.messageQueue.add(managerMessage, attachedImages);
          } catch (addError) {
            if (queueDisplayKey && session) {
              session.removeDisplayTurn(queueDisplayKey);
              mirrorBindingsRef.current = mirrorBindingsRef.current.filter(
                b => b.displayKey !== queueDisplayKey,
              );
            }
            throw addError;
          }
        } else {
          // insertOptimisticUserMessage runs synchronously inside sendMessage,
          // so pendingOptimisticTurnKey is already set at this point.
          const sendPromise = topicSession.sendMessage(managerMessage, attachedImages, {
            source,
            page: 'reply',
            alsoSendToChat: shouldMirrorToMainFeed ? 1 : 0,
            isQuoteSend: snapshotReplyTo ? 1 : 0,
          });
          resolvedTopicTurnKey = topicSession.pendingOptimisticTurnKey;

          topicStore.clearReplyPanelQuotedMessage();

          if (shouldMirrorToMainFeed && session) {
            const mainMessage =
              snapshotReplyTo && !data.message.reply_to
                ? {
                    ...data.message,
                    reply_to: {
                      message_id: snapshotReplyTo.message_id,
                      author: snapshotReplyTo.author,
                      text: snapshotReplyTo.text,
                    },
                  }
                : data.message;

            const messageWithImages =
              attachedImages.length > 0
                ? {
                    ...mainMessage,
                    content: [
                      ...mainMessage.content,
                      {
                        type: 'paragraph' as const,
                        content: attachedImages
                          .filter(img => img.urlPath || img.file)
                          .map(img => ({
                            type: 'img' as const,
                            path: img.urlPath ?? (img.file ? URL.createObjectURL(img.file) : ''),
                            alt: img.name,
                            size: img.size,
                            mimeType: img.type,
                          })),
                      },
                    ],
                  }
                : mainMessage;

            const displayKey = session.appendDisplayUserMessage(messageWithImages, Date.now());
            mirrorBindingsRef.current.push({
              mainSessionId: session.id,
              topicSessionId: topicSession.id,
              displayKey,
              startIndex: topicSession.chatTurns.length,
              topicClientTurnKey: resolvedTopicTurnKey,
              resolvedUserMessageId: null,
              persisted: false,
            });

            // Roll back the display turn if the send ultimately fails.
            sendPromise.catch(error => {
              appViewModel.showErrorToast(t`Message wasn’t sent`, error);
              session.removeDisplayTurn(displayKey);
              mirrorBindingsRef.current = mirrorBindingsRef.current.filter(
                b => b.displayKey !== displayKey,
              );
            });
          } else {
            sendPromise.catch(error => {
              appViewModel.showErrorToast(t`Message wasn’t sent`, error);
            });
          }

          return true;
        }

        topicStore.clearReplyPanelQuotedMessage();

        return true;
      } catch (error) {
        appViewModel.showErrorToast(t`Message wasn’t sent`, error);
        return false;
      }
    },
    [topicSession, handleSend, session],
  );

  const topicChatboxData = useMemo(() => new ChatboxData(), []);

  // Mirror assistant / tool output from the topic (reply-panel) session into
  // the main conversation as display-only turns. Bindings are registered by
  // `handleTopicSend` whenever "Also send to conversation" is checked.
  useEffect(() => {
    if (!topicSession) return;
    return reaction(
      () => topicSession.chatTurns,
      topicTurns => {
        const bindings = mirrorBindingsRef.current;
        if (bindings.length === 0) return;
        for (const binding of bindings) {
          if (binding.topicSessionId !== topicSession.id) {
            continue;
          }
          const mainSession = workspace?.findSessionById(binding.mainSessionId);
          if (!mainSession) {
            continue;
          }

          let topicTurn: (typeof topicTurns)[number] | undefined;
          if (binding.topicClientTurnKey) {
            topicTurn = topicTurns.find(turn => turn.clientTurnKey === binding.topicClientTurnKey);
            // Optimistic turn was replaced by the real turn after history reload:
            // fall back to resolvedUserMessageId to re-anchor the binding.
            if (!topicTurn && binding.resolvedUserMessageId != null) {
              topicTurn = topicTurns.find(
                turn => turn.userMessageId === binding.resolvedUserMessageId,
              );
              if (topicTurn?.clientTurnKey) {
                binding.topicClientTurnKey = topicTurn.clientTurnKey;
              }
            }
          } else {
            // First observation after send: resolve the unresolved binding to
            // the first turn at/after the recorded start index that has a
            // stable clientTurnKey (the optimistic / real user-message turn).
            for (let i = binding.startIndex; i < topicTurns.length; i++) {
              const candidate = topicTurns[i];
              if (candidate?.clientTurnKey) {
                binding.topicClientTurnKey = candidate.clientTurnKey;
                if (candidate.userMessageId != null) {
                  binding.resolvedUserMessageId = Number(candidate.userMessageId);
                }
                topicTurn = candidate;
                break;
              }
            }
          }

          // Record the real userMessageId once it becomes available so we can
          // survive a history reload that replaces the optimistic clientTurnKey.
          if (topicTurn?.userMessageId != null && binding.resolvedUserMessageId == null) {
            binding.resolvedUserMessageId = Number(topicTurn.userMessageId);
          }

          if (!topicTurn) {
            continue;
          }
          mainSession.updateDisplayTurnMirror(binding.displayKey, topicTurn);

          if (!topicTurn.wip && !binding.persisted && topicTurn.userMessage) {
            binding.persisted = true;
            let agentText = '';
            for (let i = topicTurn.agentWorkingTree.messages.length - 1; i >= 0; i--) {
              const m = topicTurn.agentWorkingTree.messages[i];
              if (m.type === 'view' && m.textType === 'text') {
                agentText = m.text;
                break;
              }
            }
            void ipcService.sessions.persistMirrorTurn(
              binding.mainSessionId,
              topicTurn.userMessage,
              agentText,
              Date.now(),
              binding.topicSessionId,
            );
          }
        }
      },
      { fireImmediately: true },
    );
  }, [topicSession, workspace]);

  const renderTopicRightPanel = () => {
    if (!showTopicPanel || !session) return null;
    const replyConversationId = topicSessionId
      ? `topic:${topicSessionId}`
      : `reply:${session.id}:${topicStore.replyPanelMessage?.parentMsgId ?? 'panel'}`;
    return (
      <MessageReplyPanel
        session={session}
        onLocateInFeed={locateManagerFeedTarget}
        isEnlarged={isTopicPanelEnlarged}
        onToggleEnlarge={toggleTopicPanelEnlarged}
        onSend={handleTopicSend}
        onNextActionSend={item => {
          const content = [
            { type: 'paragraph' as const, content: [{ type: 'text' as const, text: item.prompt }] },
          ];
          const chatbox = topicChatboxRef.current;
          void nextPromptPluginAuthorizationController.requestSend({
            sessionId: replyConversationId,
            prompt: item.prompt,
            pluginId: item.plugin,
            onSend: () => {
              void chatbox?.send('suggestion', content);
            },
          });
        }}
        headerTrailing={undefined}
        chatbox={
          <>
            <ComposioDailyLimitBanner
              sessionId={replyConversationId}
              turn={topicSession?.lastTurn}
            />
            <NextPromptPluginAuthorizationBanner sessionId={replyConversationId} />
            <Chatbox
              ref={topicChatboxRef}
              onControllerChange={bindReplyChatbox}
              onSend={handleTopicSend}
              onStop={handleTopicStop}
              btnType={topicBtnType}
              testIdPrefix={`chat-composer-manager-reply-session-${sessionId}-topic-${topicSessionId ?? 'none'}`}
              cacheKey={`topic-reply-${topicSessionId ?? ''}`}
              chatboxData={topicChatboxData}
              placeholder={t`What would you like Verdent to work on? Use @ to add context.`}
              managerMode
              managerSessionId={session.id}
              getSendSnapshot={getTopicSendSnapshot}
              useReplyPanelQuote
              compactWidthThreshold={LAYOUT_WIDTHS.REPLY_CHATBOX_COMPACT_THRESHOLD}
            />
          </>
        }
      />
    );
  };

  const centerPanelClassName =
    centerPanelClassNameOverride ??
    clsx(
      'flex h-full w-full min-w-0 flex-col',
      showNewManagerExperience ? 'bg-transparent' : 'bg-background-manager-background-v2',
      showRightPanel ? 'border-r-0' : '',
    );

  const renderRightPanelContent = () =>
    effectiveShowTopicPanel ? (
      <aside
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        className='flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-background-manager-background-v2'
      >
        {renderedSearchPanel ? (
          <div className='flex-1 min-h-0 min-w-0 overflow-hidden flex flex-col'>
            {renderedSearchPanel}
          </div>
        ) : (
          <div className='flex-1 min-h-0 min-w-0 overflow-hidden flex flex-col'>
            {renderTopicRightPanel()}
          </div>
        )}
      </aside>
    ) : (
      <>
        {showEmbedded &&
          effectiveEmbeddedProject &&
          effectiveEmbeddedWorkspace &&
          embeddedSession && (
            <aside
              style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
              className='flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-background-manager-background-v2'
            >
              <ManagerEmbeddedSessionPane
                session={embeddedSession}
                project={effectiveEmbeddedProject}
                workspace={effectiveEmbeddedWorkspace}
                projectId={effectiveEmbeddedProject.id}
                onClose={handleCloseEmbedded}
                topBarTrailing={embeddedTopBarTrailing}
                onOpenInProjectPage={onOpenEmbeddedInProjectPage}
                title={embeddedSession.parentSessionId ? t`Topic` : undefined}
                hideTopBar={embeddedPane.hideTopBar}
              />
            </aside>
          )}
        {(showTask || renderedSearchPanel) &&
          (renderedSearchPanel ? (
            <aside
              style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
              className='flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-background-manager-background-v2'
            >
              <div className='flex h-[33px] shrink-0 border-b border-black-clear-4-v2 items-center px-3'></div>
              <div className='flex-1 min-h-0 min-w-0 overflow-hidden flex flex-col'>
                {renderedSearchPanel}
              </div>
            </aside>
          ) : (
            showTask && <TaskListPanel kanbanMode />
          ))}
      </>
    );

  return (
    <div
      ref={mainAreaRef}
      className={className ?? 'flex flex-1 min-w-0 flex-col overflow-hidden'}
    >
      {titleBar}
      {/* {tabBar} */}
      <div className='relative flex flex-1 min-h-0 min-w-0 overflow-hidden'>
        <Allotment
          key={allotmentKey}
          className='min-w-0 flex-1'
          proportionalLayout={true}
          defaultSizes={
            showRightPanel
              ? (managerSession.getRightPanelSizes(sessionId, rightPanelKind) ?? [1, 1])
              : [1, 0]
          }
          onDragEnd={sizes => {
            if (showRightPanel && !isTopicPanelEnlarged) {
              managerSession.setRightPanelSizes(sessionId, rightPanelKind, sizes);
            }
          }}
        >
          <Allotment.Pane
            visible={true}
            minSize={
              topicStore.activeTab === 'task' || effectiveShowTopicPanel
                ? TASK_CENTER_DEFAULT_WIDTH
                : MANAGER_CENTER_MIN_WIDTH
            }
          >
            <Activity mode={activityMode}>
              <main className={centerPanelClassName}>{renderConversation()}</main>
            </Activity>
          </Allotment.Pane>
          <Allotment.Pane
            visible={showRightPanel && !isTopicPanelEnlarged}
            minSize={RIGHT_PANEL_MIN_WIDTH}
            preferredSize='50%'
          >
            {showRightPanel && !isTopicPanelEnlarged ? (
              <Activity mode={activityMode}>{renderRightPanelContent()}</Activity>
            ) : null}
          </Allotment.Pane>
        </Allotment>
        {showRightPanel && isTopicPanelEnlarged ? (
          <div className='absolute inset-0 z-[50] min-h-0 min-w-0 overflow-hidden bg-background-manager-background-v2'>
            <Activity mode={activityMode}>{renderRightPanelContent()}</Activity>
          </div>
        ) : null}
      </div>
    </div>
  );
});

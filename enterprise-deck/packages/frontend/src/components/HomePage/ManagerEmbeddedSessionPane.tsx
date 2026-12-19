import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import {
  type ChatboxSendData,
  type ChatboxSendSource,
  sendRunningAwareUserMessage,
} from '@verdent/app-shared-ui/chatbox';
import { Spinner } from '@verdent/design';
import {
  BackIcon,
  ClosureIcon,
  ExpandLargeWindowIcon,
  TodoIcon,
} from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import { isSingleThinkLevel } from '@verdent/shared/functions';
import { reaction } from 'mobx';
import { observer } from 'mobx-react-lite';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { appViewModel } from '@/components/AppViewModel';
import { Motion } from '@/components/Motion';
import { SessionConversationSurface } from '@/components/SessionConversationSurface';
import { appController } from '@/models/AppController';
import { topicStore } from '@/models/TopicStore';
import { openSessionTarget } from '@/services/WindowNavigationService';
import type { ProjectModel } from '../../models/ProjectModel';
import type { SessionModel } from '../../models/SessionModel';
import type { WorkspaceModel } from '../../models/WorkspaceModel';
import {
  AddToChatProvider,
  AddToChatTarget,
  useAddToChatControllerBinding,
} from '../AddToChat';
import type { ChatboxController } from '../Chatbox/ChatboxController';
import { logChatboxStop } from '../Chatbox/logChatbox';
import {
  FeedLocateExecutionProvider,
  type ProjectFeedLocateRequest,
} from '../ConversationSearch/feedLocate';
import { SessionHeader } from '../ProjectPage/SessionHeader';
import { createEmbeddedSessionViewModels } from './createEmbeddedSessionViewModels';
import { logManagerPanelDisplay } from './logHome';

interface ManagerEmbeddedSessionPaneProps {
  session: SessionModel;
  project: ProjectModel;
  workspace: WorkspaceModel;
  projectId: number;
  onClose: () => void;
  topBarTrailing?: ReactNode;
  onOpenInProjectPage?: () => void;
  title?: string;
  hideTopBar?: boolean;
}

export const ManagerEmbeddedSessionPane = observer(function ManagerEmbeddedSessionPane(
  props: ManagerEmbeddedSessionPaneProps,
) {
  return (
    <AddToChatProvider workspaceId={`manager-embedded-${props.session.id}`}>
      <ManagerEmbeddedSessionPaneInner {...props} />
    </AddToChatProvider>
  );
});

const ManagerEmbeddedSessionPaneInner = observer(function ManagerEmbeddedSessionPaneInner({
  session,
  project,
  workspace,
  projectId,
  onClose,
  topBarTrailing,
  onOpenInProjectPage,
  title,
  hideTopBar,
}: ManagerEmbeddedSessionPaneProps) {
  useLingui();
  const chatboxRef = useRef<ChatboxController>(null);
  const bindMainChatbox = useAddToChatControllerBinding(AddToChatTarget.Main);
  const [surfaceReady, setSurfaceReady] = useState(false);
  const [feedLocateRequest, setFeedLocateRequest] = useState<ProjectFeedLocateRequest>();
  const [prevSessionId, setPrevSessionId] = useState(session.id);

  if (prevSessionId !== session.id) {
    setPrevSessionId(session.id);
    setSurfaceReady(false);
  }

  const { projectView, workspaceView } = useMemo(
    () => createEmbeddedSessionViewModels(project, workspace, session),
    [project, session, workspace],
  );

  useEffect(() => {
    setFeedLocateRequest(undefined);
  }, [session.id]);

  useEffect(() => {
    logManagerPanelDisplay('task');
  }, [session.id]);

  useEffect(() => {
    return reaction(
      () => ({
        configedByUser: session.chatboxData.configedByUser,
        lastModelConfig: session.lastModelConfig,
      }),
      ({ configedByUser, lastModelConfig }) => {
        if (configedByUser) return;
        if (lastModelConfig) {
          session.updateChatboxAgentConfigData(lastModelConfig);
          if (isSingleThinkLevel(lastModelConfig) && lastModelConfig.agentModel) {
            session.chatboxData.restoreManagerWorkerCapabilitySelection(
              lastModelConfig.agentModel,
              lastModelConfig.thinkLevel,
            );
          }
        }
      },
      { fireImmediately: true },
    );
  }, [session]);

  useEffect(() => {
    session.setTelemetryContext({ from: 'manager', page: 'task' });
    return () => {
      session.setTelemetryContext(null);
    };
  }, [session]);

  useEffect(() => {
    let frame1 = 0;
    let frame2 = 0;
    frame1 = requestAnimationFrame(() => {
      frame2 = requestAnimationFrame(() => {
        setSurfaceReady(true);
      });
    });

    return () => {
      cancelAnimationFrame(frame1);
      cancelAnimationFrame(frame2);
    };
  }, [session.id]);

  const handleSend = useCallback(
    async (data: ChatboxSendData, source: ChatboxSendSource) => {
      try {
        const { message, attachedImages } = data;
        if (!message.content.length) return true;

        const editingMessageId = chatboxRef.current?.editingQueueMessageId;
        if (editingMessageId) {
          if (source === 'queue' || source === 'keyboard') {
            await session.messageQueue.updateWithAttachedImages(
              editingMessageId,
              message,
              attachedImages,
            );
            if (chatboxRef.current) {
              chatboxRef.current.editingQueueMessageId = null;
            }
            return true;
          }

          await session.messageQueue.remove(editingMessageId);
          if (chatboxRef.current) {
            chatboxRef.current.editingQueueMessageId = null;
          }
        }

        const result = await sendRunningAwareUserMessage({
          sessionStatus: session.status,
          lastTurnWip: session.lastTurn?.wip,
          expectedTurnId: session.lastTurn?.userMessageId,
          hasPermissionPending:
            !!session.lastTurn?.permissionPendings &&
            Object.keys(session.lastTurn.permissionPendings).length > 0,
          hasQueuedMessages: session.messageQueue.count > 0,
          queuePausedByInterruption: session.messageQueue.messages.some(
            queuedMessage => queuedMessage.pausedReason === 'interrupted',
          ),
          projectType: project.type,
          source,
          editingQueueMessageId: chatboxRef.current?.editingQueueMessageId,
          message,
          sendMessage: async ({ expectedTurnId }) => {
            await session.sendMessage(message, attachedImages, {
              source,
              page: 'task',
              expectedTurnId,
            });
            return true;
          },
          addToQueue: async () => {
            await session.messageQueue.add(message, attachedImages);
            return true;
          },
        });
        if (result.kind === 'blocked') {
          return false;
        }
        return true;
      } catch (error) {
        appViewModel.showErrorToast(t`Message wasn’t sent`, error);
        return false;
      }
    },
    [session],
  );

  const handleStop = useCallback(() => {
    logChatboxStop({ session, project, workspace, page: 'task' });
    void session.stop('manager_embedded_stop_button', 'user_stop');
  }, [session, project, workspace]);

  const handleOpenInProjectPage = useCallback(() => {
    if (onOpenInProjectPage) {
      onOpenInProjectPage();
    } else {
      void openSessionTarget({ source: project.sourceKind, projectId, sessionId: session.id });
    }
  }, [onOpenInProjectPage, project.sourceKind, projectId, session.id]);

  const isGenerating = session.status === 'running' && session.lastTurn?.wip === true;
  const btnType = isGenerating ? 'stop' : 'send';
  const scrollerId = `manager-embedded-chat-root-scroller-${session.id}`;
  const feedLocateTransaction = appController.managerSession.feedLocateTransaction;
  const canRestoreReplyPanel = topicStore.canRestoreReplyPanelFor(
    appController.managerSession.embeddedSessionPane.selectedSessionId,
  );
  const handleBackToReplyThread = useCallback(() => {
    appController.managerSession.embeddedSessionPane.close();
    if (appViewModel.activeRightPanel === 'embedded') {
      appViewModel.setActiveRightPanel(null, { persist: false });
    }
    topicStore.restoreReplyPanel();
  }, []);

  useEffect(() => {
    if (!surfaceReady) return;
    const transaction = feedLocateTransaction;
    if (
      !transaction ||
      transaction.surface !== 'embedded' ||
      transaction.sessionId !== session.id ||
      transaction.phase !== 'window-committed' ||
      transaction.index === null
    ) {
      setFeedLocateRequest(undefined);
      return;
    }

    const { key, targetMessageId } = transaction;
    setFeedLocateRequest({
      key,
      kind: 'message',
      sessionId: session.id,
      localTurnIndex: transaction.index,
      messageId: targetMessageId,
      onComplete: result => {
        if (result.key !== key) return;
        setFeedLocateRequest(undefined);
        appController.managerSession.completeFeedLocateTransaction(key);
      },
      onFailed: result => {
        if (result.key !== key) return;
        setFeedLocateRequest(undefined);
        appController.managerSession.failFeedLocateTransaction(key);
      },
    });
  }, [feedLocateTransaction, session, surfaceReady]);

  const topBar = (
    <div className='flex gap-[18px] items-center px-3 py-[11px] flex-none border-b border-black-clear-4-v2'>
      <div className='flex gap-2 flex-1 min-w-0 items-center'>
        {canRestoreReplyPanel ? (
          <IconButton
            icon={<BackIcon size={14} />}
            size='sm'
            tooltip={t`Back to reply thread`}
            onPress={handleBackToReplyThread}
          />
        ) : (
          <div className='shrink-0'>
            <TodoIcon size={14} />
          </div>
        )}
        <div className='flex items-center gap-1.5 min-w-0 flex-1'>
          <p className='text-[13px] font-semibold leading-[20px] text-black-clear-85-v2 shrink-0'>
            {title ?? t`Task`}
          </p>
        </div>
      </div>
      <div className='flex items-center gap-1 shrink-0'>
        {!topBarTrailing && (
          <IconButton
            icon={<ExpandLargeWindowIcon size={14} />}
            size='sm'
            tooltip={t`Open in project page`}
            onPress={handleOpenInProjectPage}
          />
        )}
        {topBarTrailing}
        <IconButton
          icon={<ClosureIcon size={14} className='[&>path]:fill-opacity-100' />}
          size='sm'
          tooltip={t`Close`}
          onPress={onClose}
        />
      </div>
    </div>
  );

  return (
    <Motion
      className='flex flex-col h-full relative'
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
    >
      {!hideTopBar && topBar}
      <SessionHeader
        session={session}
        project={project}
        projectName={`${project.name} · ${workspace.name}`}
        onTabChange={tab => {
          if (tab === 'raw') handleOpenInProjectPage();
        }}
        activeTab='editor'
        hideMore
      />
      {surfaceReady ? (
        <FeedLocateExecutionProvider value={{ projectRequest: feedLocateRequest }}>
          <SessionConversationSurface
            session={session}
            project={projectView}
            workspace={workspaceView}
            chatboxRef={chatboxRef}
            onChatboxControllerChange={bindMainChatbox}
            onSend={handleSend}
            onStop={handleStop}
            btnType={btnType}
            chatboxData={session.chatboxData}
            cacheKey={`manager-embedded-${session.id}`}
            scrollerId={scrollerId}
            telemetryPage='task'
            className='flex flex-col flex-1 min-h-0'
            bodyClassName='flex-1 min-h-0 relative w-full'
            footerClassName='p-4 pt-0 flex-none relative z-10 w-full max-w-[832px] mx-auto'
          />
        </FeedLocateExecutionProvider>
      ) : (
        <>
          <div className='flex-1 min-h-0 flex items-center justify-center'>
            <Spinner size='sm' />
          </div>
          <div className='pb-3 pt-0 px-3 flex-none h-[84px]' />
        </>
      )}
    </Motion>
  );
});

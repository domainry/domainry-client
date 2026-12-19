import { MessageList } from '@/components/ChatMessage/containers';
import { ChatMessageProvider } from '@/components/ChatMessage/providers/ChatMessageProvider';
import { ComposioDailyLimitBanner } from '@/components/ComposioDailyLimitBanner/ComposioDailyLimitBanner';
import {
  FeedConversationSearchBar,
  type FeedSearchOccurrenceContext,
  useFeedConversationSearch,
} from '@/components/ConversationSearch';
import {
  FeedLocateExecutionProvider,
  type ProjectFeedLocateRequest,
} from '@/components/ConversationSearch/feedLocate';
import { openUrlInPreview } from '@/components/MobileHtmlPreview/openUrlInPreview';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  type ChatboxSendData,
  type ChatboxSendSource,
  sendRunningAwareUserMessage,
} from '@verdent/app-shared-ui/chatbox';
import type { FeedSearchScope } from '@verdent/core/repositories/ConversationMessageRepository';
import { Button, cn } from '@verdent/design';
import { BackIcon } from '@verdent/design/icons';
import type { QueuedMessage } from '@verdent/shared';
import { isPresetThinkLevel } from '@verdent/shared/functions';
import { reaction } from 'mobx';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SloganIcon } from '../../../generated/icons';
import { appController } from '../../../models/AppController';
import { MessageQueueModel } from '../../../models/MessageQueueModel';
import type { ProjectModel } from '../../../models/ProjectModel';
import { sessionKey } from '../../../models/projectSource';
import { isLongRunManagedChildSession } from '../../../models/workspaceSessionHierarchy';

import { telemetryService } from '../../../services/TelemetryService';
import { createTabContextFromProject } from '../../../utils/createTabContext';
import { hasImageContent } from '../../../utils/FileTypeUtils';
import { findByokTextOnlyTargetModel } from '../../../utils/imageModelCompatibility';
import { sendMultiModelMessages } from '../../../utils/multiModelSend';
import { stripGatewayPrefix } from '../../../utils/parseGatewayHeader';
import {
  getCreateSessionModeFromMessage,
  normalizeMessageForRuntime,
} from '../../../utils/sessionCreateMode';
import { AddToChatTarget, useAddToChatControllerBinding } from '../../AddToChat';
import { appViewModel } from '../../AppViewModel';
import { ArchivedSessionPanel } from '../../ArchivedSessionPanel';
import { Chatbox } from '../../Chatbox';
import type { ChatboxController } from '../../Chatbox/ChatboxController';
import { ChatboxData } from '../../Chatbox/ChatboxData';
import { logChatboxStop } from '../../Chatbox/logChatbox';
import { MessageQueuePanel } from '../../Chatbox/MessageQueue';
import { useQueueSteerTelemetry } from '../../Chatbox/MessageQueue/logQueueSteer';
import { Logo } from '../../HomePage/Logo';
import { logEditorPanelClick } from '../../MonacoDiffViewer/logEditorPanel';
import { NextPromptPluginAuthorizationBanner } from '../../NextPromptPluginAuthorization/NextPromptPluginAuthorizationBanner';
import { NewTaskConversationQuickActions } from '../../QuickActions/NewTaskQuickActions';
import { SessionHeader } from '../SessionHeader';
import { MultiModelCards } from './MultiModelCards';

export interface ChatPaneProps {
  project: ProjectModel;
  dragHandleProps?: Record<string, unknown>;
  onClose: () => void;
  /** Hide the built-in SessionHeader (when header is rendered externally) */
  hideHeader?: boolean;
}

export const ChatPane = observer((props: ChatPaneProps) => {
  useLingui();
  const { project, dragHandleProps = {}, onClose, hideHeader = false } = props;
  const activeSession = project.activeSession;
  const layoutModel = project.activeSessionLayout;
  const chatboxRef = useRef<ChatboxController>(null);
  const [chatboxController, setChatboxController] = useState<ChatboxController | null>(null);
  const bindMainChatbox = useAddToChatControllerBinding(AddToChatTarget.Main);
  const handleChatboxControllerChange = useCallback(
    (controller: ChatboxController | null) => {
      setChatboxController(controller);
      bindMainChatbox(controller);
    },
    [bindMainChatbox],
  );
  const locateRequestSeqRef = useRef(0);
  const pendingProjectFeedLocateRef = useRef<
    ((result: { status: 'completed' | 'failed' }) => void) | null
  >(null);
  const [projectFeedLocateRequest, setProjectFeedLocateRequest] =
    useState<ProjectFeedLocateRequest>();
  const showScrollToBottom = !!activeSession?.scrollController.isNodeLocked('chat-root-scroller');
  const effectiveSession = project.displaySession;
  const effectiveSessionTestIdScope = effectiveSession
    ? sessionKey({
        source: project.sourceKind,
        projectId: project.id,
        sessionId: effectiveSession.id,
      })
    : null;
  const effectiveSessionId = effectiveSession ? String(effectiveSession.id) : '';
  const effectiveSessionIsLongRunManagedChild = effectiveSession
    ? isLongRunManagedChildSession(effectiveSession, sessionId =>
        project.findSessionById(sessionId),
      )
    : false;
  const isPermissionPending =
    !!activeSession?.lastTurn?.permissionPendings &&
    Object.keys(activeSession.lastTurn.permissionPendings).length > 0;
  const btnType = effectiveSession?.stopping
    ? 'loading'
    : effectiveSession?.status === 'running'
      ? 'stop'
      : 'send';
  const quickActionTodos =
    effectiveSession?.status === 'running' || effectiveSession?.activeTurn?.wip
      ? (effectiveSession?.activeTurn?.agentWorkingTree.todos ?? [])
      : [];
  const isLongRunOrchestratorSession = effectiveSession?.isLongRunContext === true;
  const isLongRunModeLocked = isLongRunOrchestratorSession || effectiveSessionIsLongRunManagedChild;
  const chatCacheKey =
    activeSession?.id || project.activeWorkspace?.id || `project-${project.id}-new-session`;
  const validatedFiles = useMemo(() => new Set<string>(), []);
  const validateFileReference = useCallback(() => {}, []);
  const handleFileClick = useCallback(() => {}, []);
  const feedSearchScope = useMemo<FeedSearchScope | null>(
    () => (effectiveSession ? { type: 'task-main', sessionId: effectiveSession.id } : null),
    [effectiveSession?.id],
  );

  useEffect(() => {
    locateRequestSeqRef.current += 1;
    pendingProjectFeedLocateRef.current?.({ status: 'failed' });
    pendingProjectFeedLocateRef.current = null;
    setProjectFeedLocateRequest(undefined);
  }, [effectiveSession?.id]);

  useEffect(() => {
    return () => {
      locateRequestSeqRef.current += 1;
      pendingProjectFeedLocateRef.current?.({ status: 'failed' });
      pendingProjectFeedLocateRef.current = null;
    };
  }, []);

  const locateProjectFeedMessage = useCallback(
    async (
      messageId: number,
      options?: {
        role?: 'user' | 'assistant';
        highlight?: boolean;
      },
    ) => {
      pendingProjectFeedLocateRef.current?.({ status: 'failed' });
      pendingProjectFeedLocateRef.current = null;
      if (!effectiveSession) return { status: 'failed' as const };
      const requestKey = ++locateRequestSeqRef.current;
      const result = await effectiveSession.locateMessageWindow(messageId);
      if (requestKey !== locateRequestSeqRef.current) return { status: 'failed' as const };
      if (result.status !== 'found') return { status: 'failed' as const };
      return new Promise<{ status: 'completed' | 'failed' }>(resolve => {
        pendingProjectFeedLocateRef.current = resolve;
        setProjectFeedLocateRequest({
          key: requestKey,
          kind: 'message',
          sessionId: effectiveSession.id,
          localTurnIndex: result.localTurnIndex,
          messageId,
          role: options?.role,
          highlight: options?.highlight,
          onComplete: locateResult => {
            if (locateResult.key !== requestKey) return;
            if (locateRequestSeqRef.current !== requestKey) return;
            pendingProjectFeedLocateRef.current = null;
            setProjectFeedLocateRequest(undefined);
            resolve({ status: 'completed' });
          },
          onFailed: locateResult => {
            if (locateResult.key !== requestKey) return;
            if (locateRequestSeqRef.current !== requestKey) return;
            pendingProjectFeedLocateRef.current = null;
            setProjectFeedLocateRequest(undefined);
            resolve({ status: 'failed' });
          },
        });
      });
    },
    [effectiveSession],
  );

  const handleLocateFeedSearchOccurrence = useCallback(
    async (context: FeedSearchOccurrenceContext) => {
      pendingProjectFeedLocateRef.current?.({ status: 'failed' });
      pendingProjectFeedLocateRef.current = null;
      if (!effectiveSession) return { status: 'failed' as const };
      const requestKey = ++locateRequestSeqRef.current;
      const result = await effectiveSession.locateMessageWindow(context.result.msgId);
      if (requestKey !== locateRequestSeqRef.current) return { status: 'failed' as const };
      if (result.status !== 'found') return { status: 'failed' as const };

      return new Promise<{ status: 'completed' | 'failed' }>(resolve => {
        pendingProjectFeedLocateRef.current = resolve;
        setProjectFeedLocateRequest({
          key: requestKey,
          kind: 'search-match',
          sessionId: effectiveSession.id,
          localTurnIndex: result.localTurnIndex,
          messageId: context.result.msgId,
          role: context.result.role,
          query: context.query,
          occurrenceIndex: context.occurrenceIndex,
          onComplete: locateResult => {
            if (locateResult.key !== requestKey) return;
            if (locateRequestSeqRef.current !== requestKey) return;
            pendingProjectFeedLocateRef.current = null;
            setProjectFeedLocateRequest(undefined);
            resolve({ status: 'completed' });
          },
          onFailed: locateResult => {
            if (locateResult.key !== requestKey) return;
            if (locateRequestSeqRef.current !== requestKey) return;
            pendingProjectFeedLocateRef.current = null;
            setProjectFeedLocateRequest(undefined);
            resolve({ status: 'failed' });
          },
        });
      });
    },
    [effectiveSession],
  );

  const feedSearch = useFeedConversationSearch({
    session: effectiveSession,
    scope: feedSearchScope,
    transport: project.transport,
    telemetryPage: 'worker',
    locateOccurrence: handleLocateFeedSearchOccurrence,
  });

  useEffect(() => {
    const pending = appViewModel.pendingProjectFeedLocate;
    if (!pending || !effectiveSession || pending.sessionId !== effectiveSession.id) return;

    let cancelled = false;
    void (async () => {
      const result = await locateProjectFeedMessage(pending.messageId, { role: pending.role });
      if (!cancelled && result?.status === 'completed') {
        pending.afterLocate?.();
        appViewModel.consumeProjectFeedLocate(pending.key);
      } else if (!cancelled) {
        appViewModel.consumeProjectFeedLocate(pending.key);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [effectiveSession, locateProjectFeedMessage, appViewModel.pendingProjectFeedLocate]);

  useEffect(() => {
    if (!activeSession) return;
    return reaction(
      () => ({
        configedByUser: activeSession.chatboxData.configedByUser,
        lastModelConfig: activeSession.lastModelConfig,
      }),
      ({ configedByUser, lastModelConfig }) => {
        if (configedByUser) return;
        if (lastModelConfig) {
          activeSession.updateChatboxAgentConfigData(lastModelConfig);
        }
      },
      { fireImmediately: true },
    );
  }, [activeSession]);

  // Call telemetry when session starts working (has messages)
  useEffect(() => {
    if (activeSession?.id) {
      const action_data = {
        page: 'chat',
        source: 'deck',
        type: 'display' as const,
      };
      telemetryService.show(action_data);
    }
  }, [activeSession?.id, project.activeWorkspace?.id, project.id]);

  const scrollToBottom = useCallback(() => {
    const element = document.getElementById('chat-root-scroller');
    if (!element || !activeSession) return;
    activeSession.scrollController.releaseNodeScrollTop('chat-root-scroller');
    element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
  }, [activeSession]);

  const validateVisionCompatibility = (
    message: ChatboxSendData['message'],
    attachedImages: ChatboxSendData['attachedImages'],
    multiModelTargets?: { enabled: boolean; models: string[] },
  ): boolean => {
    if (
      !findByokTextOnlyTargetModel({
        agentModel: message.agentModel,
        selectedMultiModels: multiModelTargets?.models ?? [],
        multiModelEnabled: multiModelTargets?.enabled === true,
        models: appController.agentModels,
      }) ||
      (attachedImages.length === 0 && !hasImageContent(message.content))
    ) {
      return true;
    }
    appViewModel.showErrorToast(
      t`Model does not support images`,
      t`BYOK text-only models cannot receive images. Switch to a vision-enabled model or remove the images.`,
    );
    return false;
  };

  const handleSend = async (data: ChatboxSendData, source: ChatboxSendSource) => {
    const { attachedImages, planRules, nonce, timestamp } = data;
    const message = normalizeMessageForRuntime(data.message);

    // If the optimistic enqueue fired but this send doesn't actually flow
    // through `session.sendMessage(nonce)` (queue-add / queue-edit / multi
    // model / first-send-create-session / errors), drop the pending turn so
    // the UI doesn't leak a ghost bubble until TTL fires.
    const rollbackOptimistic = () => {
      if (nonce && effectiveSession) {
        effectiveSession.pendingOutbox.fail(nonce);
      }
    };

    const editingMessageId = chatboxRef.current?.editingQueueMessageId;
    if (editingMessageId && effectiveSession) {
      rollbackOptimistic();
      if (source === 'queue' || source === 'keyboard') {
        if (!validateVisionCompatibility(message, attachedImages)) return false;
        try {
          await effectiveSession.messageQueue.updateWithAttachedImages(
            editingMessageId,
            message,
            attachedImages,
          );
          if (chatboxRef.current) {
            chatboxRef.current.editingQueueMessageId = null;
          }
          return true;
        } catch (error) {
          appViewModel.showErrorToast(t`Failed to update queue item`, error);
          return false;
        }
      } else {
        await effectiveSession.messageQueue.remove(editingMessageId);
        if (chatboxRef.current) {
          chatboxRef.current.editingQueueMessageId = null;
        }
      }
    }

    if (effectiveSession) {
      const addToQueue = async () => {
        rollbackOptimistic();
        if (!validateVisionCompatibility(message, attachedImages)) return false;
        try {
          await effectiveSession.messageQueue.add(message, attachedImages);
          return true;
        } catch (error) {
          appViewModel.showErrorToast(t`Failed to add to queue`, error);
          return false;
        }
      };
      try {
        const result = await sendRunningAwareUserMessage({
          sessionStatus: effectiveSession.status,
          lastTurnWip: effectiveSession.lastTurn?.wip,
          expectedTurnId: effectiveSession.lastTurn?.userMessageId,
          hasPermissionPending:
            !!effectiveSession.lastTurn?.permissionPendings &&
            Object.keys(effectiveSession.lastTurn.permissionPendings).length > 0,
          hasQueuedMessages: effectiveSession.messageQueue.count > 0,
          queuePausedByInterruption: effectiveSession.messageQueue.messages.some(
            queuedMessage => queuedMessage.pausedReason === 'interrupted',
          ),
          projectType: project.type,
          source,
          editingQueueMessageId: chatboxRef.current?.editingQueueMessageId,
          message,
          sendMessage: async ({ expectedTurnId }) => {
            const isRunningSteerSend = expectedTurnId !== null && expectedTurnId !== undefined;
            if (isRunningSteerSend) {
              rollbackOptimistic();
            }
            if (!validateVisionCompatibility(message, attachedImages)) {
              rollbackOptimistic();
              return false;
            }
            await effectiveSession.sendMessage(message, attachedImages, {
              source,
              page: 'work',
              nonce: isRunningSteerSend ? undefined : nonce,
              timestamp,
              expectedTurnId,
            });
            return true;
          },
          addToQueue,
        });
        return result.kind !== 'blocked';
      } catch (error) {
        appViewModel.showErrorToast(t`Message wasn’t sent`, error);
        return false;
      }
    }

    rollbackOptimistic();
    if (!project.activeWorkspace) return false;

    const models = chatboxRef.current?.chatboxData.selectedMultiModels ?? [];
    const isMultiModel = chatboxRef.current?.chatboxData.multiModel && models.length > 1;
    if (
      !validateVisionCompatibility(message, attachedImages, {
        enabled: isMultiModel === true,
        models,
      })
    ) {
      return false;
    }

    if (isMultiModel) {
      try {
        const currentWorkspace = project.activeWorkspace;

        const result = await sendMultiModelMessages({
          project,
          workspace: currentWorkspace,
          models,
          message,
          attachedImages,
          planRules,
          source,
          page: 'work',
          getMultiModelThinkLevel: key =>
            chatboxRef.current?.chatboxData.getMultiModelThinkLevel(key),
        });

        project.selectSession(result.anchorSessionId);

        currentWorkspace.newTaskDraft?.clear();
      } catch (error) {
        project.selectSession(undefined);
        appViewModel.showErrorToast(t`Message wasn’t sent`, error);
        return false;
      }
    } else {
      try {
        const session = await project.activeWorkspace.createSession({
          mode: getCreateSessionModeFromMessage(message),
        });
        if (!session) {
          throw new Error(t`Failed to create task`);
        }
        const configData = {
          thinkLevel: message.thinkLevel,
          mode: message.mode,
          agentModel: message.agentModel,
          planModel: message.planModel,
          reviewModel: message.reviewModel,
          ...(isPresetThinkLevel(message) && {
            presetId: message.presetId,
          }),
          planRules,
        };
        session.updateChatboxAgentConfigData(configData);
        project.selectSession(session.id);
        await session.sendMessage(message, attachedImages, { source, page: 'work' });
        project.activeWorkspace.newTaskDraft?.clear();
      } catch (error) {
        project.selectSession(undefined);
        appViewModel.showErrorToast(t`Message wasn’t sent`, error);
        return false;
      }
    }
    return true;
  };

  const handleStop = () => {
    if (effectiveSession) {
      logChatboxStop({
        session: effectiveSession,
        project,
        workspace: project.displayWorkspace,
      });
      effectiveSession.stop('chat_pane_stop_button', 'user_stop');
    }
  };

  const handleCancelQueueEdit = useCallback(async () => {
    const editingMessageId = chatboxRef.current?.editingQueueMessageId;
    if (editingMessageId && effectiveSession) {
      await effectiveSession.messageQueue.clearEditing(editingMessageId);
    }
    if (chatboxRef.current) {
      chatboxRef.current.editingQueueMessageId = null;
      chatboxRef.current.editor?.commands.clearContent();
      chatboxRef.current.editorController.imageAttachmentController.clearImages();
    }
  }, [effectiveSession]);

  const handleQueueEdit = useCallback(
    async (item: QueuedMessage) => {
      if (!chatboxRef.current) return;
      const currentEditingId = chatboxRef.current.editingQueueMessageId;
      if (currentEditingId && currentEditingId !== item.id) {
        await handleCancelQueueEdit();
      }
      const attachedImages = MessageQueueModel.convertToAttachedImages(item.images, item.id);
      chatboxRef.current.restoreUserMessage(stripGatewayPrefix(item.message), attachedImages);
      chatboxRef.current.editingQueueMessageId = item.id;
      chatboxRef.current.editor?.commands.focus('end');
      effectiveSession?.messageQueue.setEditing(item.id);
    },
    [effectiveSession, handleCancelQueueEdit],
  );

  const handleQueueDelete = useCallback(
    (id: string) => {
      if (chatboxRef.current?.editingQueueMessageId === id) {
        chatboxRef.current.editingQueueMessageId = null;
      }
      effectiveSession?.messageQueue.remove(id);
    },
    [chatboxRef, effectiveSession],
  );

  const handleQueueReorder = useCallback(
    (messageId: string, newIndex: number) => {
      effectiveSession?.messageQueue.reorder(messageId, newIndex);
    },
    [effectiveSession],
  );

  const handleQueueResume = useCallback(() => {
    void effectiveSession?.messageQueue.resume();
  }, [effectiveSession]);

  const handleQueueSendNow = useCallback(
    (messageId: string) => {
      if (!effectiveSession || effectiveSession.status === 'running') return;
      void effectiveSession.sendQueuedMessage(messageId).catch(error => {
        appViewModel.showErrorToast(t`Message wasn’t sent`, error);
      });
    },
    [effectiveSession],
  );

  const canQueueItemSteer = useCallback(
    (messageId: string) => {
      if (!effectiveSession) return false;
      return effectiveSession.canSteerQueuedMessage(messageId, {
        projectType: project.type,
        hasPermissionPending:
          !!effectiveSession.lastTurn?.permissionPendings &&
          Object.keys(effectiveSession.lastTurn.permissionPendings).length > 0,
      });
    },
    [effectiveSession, project.type],
  );

  const effectiveWorkspace = effectiveSession
    ? (project.findWorkspaceBySessionId(effectiveSession.id) ?? project.activeWorkspace)
    : project.activeWorkspace;
  const handleOpenMessageLink = useCallback(
    (href: string) =>
      openUrlInPreview({
        url: href,
        projectRef: project.ref,
        workspacePath: effectiveWorkspace?.path,
      }),
    [effectiveWorkspace?.path, project.key],
  );
  const logQueueSteerClick = useQueueSteerTelemetry({
    session: effectiveSession,
    project,
    workspace: effectiveWorkspace,
    page: 'chat',
    canSteer: canQueueItemSteer,
  });

  const handleQueueSteer = useCallback(
    (messageId: string) => {
      if (!effectiveSession) return;
      logQueueSteerClick(messageId);
      effectiveSession.steerQueuedMessage(messageId, {
        projectType: project.type,
        hasPermissionPending:
          !!effectiveSession.lastTurn?.permissionPendings &&
          Object.keys(effectiveSession.lastTurn.permissionPendings).length > 0,
      }).catch(error => {
        appViewModel.showErrorToast(t`Message wasn’t sent`, error);
      });
    },
    [effectiveSession, logQueueSteerClick, project.type],
  );

  useEffect(() => {
    if (isLongRunModeLocked) {
      chatboxRef.current?.chatboxData.setMode('longrun');
      return;
    }
    const agentMode = effectiveSession?.lastTurn?.agentMode;
    chatboxRef.current?.chatboxData.setMode(
      agentMode === 'plan' ? 'plan' : 'normal',
      agentMode === 'plan'
        ? (chatboxRef.current?.chatboxData.planModeSource ??
            effectiveSession?.activePlanModeSource)
        : undefined,
    );
  }, [
    effectiveSession?.activePlanModeSource,
    effectiveSession?.id,
    effectiveSession?.lastTurn?.agentMode,
    isLongRunModeLocked,
  ]);

  useEffect(() => {
    if (!effectiveSession || !chatboxRef.current) return;
    const editingMessage = effectiveSession.messageQueue.messages.find(m => m.status === 'editing');
    if (editingMessage && !chatboxRef.current.editingQueueMessageId) {
      const attachedImages = MessageQueueModel.convertToAttachedImages(
        editingMessage.images,
        editingMessage.id,
      );
      chatboxRef.current.restoreUserMessage(
        stripGatewayPrefix(editingMessage.message),
        attachedImages,
      );
      chatboxRef.current.editingQueueMessageId = editingMessage.id;
    }
  }, [effectiveSession, effectiveSession?.messageQueue.messages]);

  const chatMessageContextValue = useMemo(() => {
    if (!effectiveSession || !project.displayWorkspace) return null;

    return {
      project,
      workspace: project.displayWorkspace,
      session: effectiveSession,
      chatboxRef,
      validatedFiles,
      validateFileReference,
      handleFileClick,
      openUrlPreview: openUrlInPreview,
    };
  }, [
    project,
    effectiveSession,
    chatboxRef,
    validatedFiles,
    validateFileReference,
    handleFileClick,
  ]);

  if (!project.activeWorkspace) return null;

  return (
    <div
      className='flex flex-auto h-full flex-col overflow-hidden !outline-none px-0'
      tabIndex={-1}
      onFocus={() => appController.shortcut.addContext('chatPanelFocused')}
      onBlur={() => appController.shortcut.removeContext('chatPanelFocused')}
    >
      {!hideHeader && (
        <div className='flex-shrink-0'>
          <SessionHeader
            session={activeSession}
            project={project}
            onClose={onClose}
            activeTab={layoutModel.detailPanelActiveTab}
            enableCloseChatArea
            onTabChange={tab => layoutModel.toggleDetailPanelActiveByType(tab)}
            onOpenDiff={
              activeSession
                ? () => {
                    logEditorPanelClick({ page: 'task_changes', target: 'open_in_editor' });
                    const sessionName = activeSession.name;
                    const displayName = sessionName
                      ? `${t`Task Changes:`} ${sessionName}`
                      : t`Changes`;
                    const context = createTabContextFromProject(project);
                    layoutModel.openChangesInEditor(
                      activeSession.id,
                      context,
                      undefined,
                      undefined,
                      undefined,
                      undefined,
                      displayName,
                    );
                  }
                : undefined
            }
            dragHandleProps={dragHandleProps}
          />
        </div>
      )}

      {/* Multi-model cards */}
      {project.activeMultiModelGroup && (
        <div className='flex-shrink-0 flex justify-center'>
          <div className='w-full max-w-[824px] px-3'>
            <MultiModelCards project={project} group={project.activeMultiModelGroup} />
          </div>
        </div>
      )}

      {/* Chat Container - Takes most of the space when session is active */}
      {effectiveSession && chatMessageContextValue && (
        <div id='chat-message-list-container' className='flex-1 min-h-0 relative'>
          <ChatMessageProvider key={effectiveSession.id} value={chatMessageContextValue}>
            <FeedLocateExecutionProvider value={{ projectRequest: projectFeedLocateRequest }}>
              <MessageList />
            </FeedLocateExecutionProvider>
          </ChatMessageProvider>
          <FeedConversationSearchBar
            open={feedSearch.open}
            query={feedSearch.query}
            resultLabel={feedSearch.resultLabel}
            highlightedOccurrence={feedSearch.highlightedOccurrence}
            occurrenceCount={feedSearch.occurrences.length}
            locateRefreshKey={feedSearch.locateRefreshKey}
            onQueryChange={feedSearch.setQuery}
            onClose={feedSearch.close}
            onMoveSelection={feedSearch.moveSelection}
          />

          {showScrollToBottom && (
            <div className='absolute bottom-4 left-1/2 -translate-x-1/2 z-50'>
              <Button
                isIconOnly
                size='sm'
                radius='full'
                className='shadow-lg bg-[rgba(255,255,255,1)] dark:bg-[rgba(56,59,61,1)] hover:bg-[rgba(245,245,245,1)] dark:hover:bg-[rgba(70,73,75,1)] text-black dark:text-white border-none'
                onClick={scrollToBottom}
              >
                <BackIcon className='rotate-[-90deg] w-4 h-4' />
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Chatbox - Conditional positioning based on active session */}
      {effectiveSession?.archived || activeSession?.archived ? (
        <ArchivedSessionPanel onUnarchive={() => project.unarchiveSession(activeSession!.id)} />
      ) : (
        <div
          className={cn(
            'pb-4 flex justify-center relative z-10',
            activeSession
              ? 'pt-0' // Bottom position when session is active
              : 'flex-1 items-start pt-4', // Center position when no session
          )}
        >
          <div
            className={cn(
              'mobile-chatbox-container w-full max-w-[824px] px-3',
              !activeSession && 'h-full flex flex-col justify-center pb-[60px]',
            )}
          >
            {!activeSession && (
              <div className='text-center mb-10 flex flex-col items-center'>
                <Logo />
                <SloganIcon className='w-[258px]' />
              </div>
            )}
            <div className='pt-2'>
              {effectiveSession && (
                <div className='w-full py-2'>
                  <NewTaskConversationQuickActions
                    scope='project'
                    telemetryContext={{
                      from: 'verdent',
                      page: 'worker',
                      position: 'above_input',
                    }}
                    chatboxRef={chatboxRef}
                    controller={chatboxController}
                    sessionId={effectiveSession.id}
                    todos={quickActionTodos}
                  />
                </div>
              )}
              {effectiveSession && effectiveSession.messageQueue.count > 0 && (
                <MessageQueuePanel
                  testIdPrefix={`message-queue-${effectiveSessionTestIdScope}`}
                  sessionId={effectiveSession.id}
                  // VER-3843: worker task 视图保留 manager 代发的 queue 条目。
                  // 这里是 project window 的 worker 会话，与 manager session 渲染逻辑无关。
                  messages={effectiveSession.messageQueue.messages}
                  isSessionIdle={effectiveSession.status !== 'running'}
                  onEdit={handleQueueEdit}
                  onDelete={handleQueueDelete}
                  onReorder={handleQueueReorder}
                  onSendNow={handleQueueSendNow}
                  canSteer={canQueueItemSteer}
                  isSteering={effectiveSession.isQueueMessageSteering}
                  onSteer={handleQueueSteer}
                  onResume={handleQueueResume}
                  onOpenMessageLink={handleOpenMessageLink}
                  queueRenderTelemetry={{
                    sessionId: effectiveSession.id,
                    page: 'chat',
                    managerMode: false,
                    gatewayChannelId: effectiveSession.gatewayChannelId,
                  }}
                />
              )}
              {effectiveSessionIsLongRunManagedChild ? (
                <div className='flex items-center gap-1.5 px-3 py-1.5 mx-3 mb-1 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 text-xs'>
                  <span className='font-medium'>
                    <Trans>Goal</Trans>
                  </span>
                  <span className='text-purple-500/70'>
                    <Trans>This task is managed by a Goal mode orchestrator</Trans>
                  </span>
                </div>
              ) : isLongRunOrchestratorSession ? (
                <div className='flex items-center gap-1.5 px-3 py-1.5 mx-3 mb-1 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 text-xs'>
                  <span className='font-medium'>
                    <Trans>Goal</Trans>
                  </span>
                  <span className='text-purple-500/70'>
                    <Trans>Goal mode task — mode is locked</Trans>
                  </span>
                </div>
              ) : null}
              {isPermissionPending ? (
                <div className='flex items-center justify-center gap-2 px-3 py-3 text-xs text-clear-500'>
                  <span className='inline-block w-1.5 h-1.5 rounded-full bg-warning animate-pulse' />
                  <Trans>Waiting for permission decision above…</Trans>
                </div>
              ) : (
                <>
                  {effectiveSession ? (
                    <>
                      <ComposioDailyLimitBanner
                        sessionId={effectiveSessionId}
                        turn={effectiveSession.lastTurn}
                      />
                      <NextPromptPluginAuthorizationBanner
                        sessionId={effectiveSessionId}
                      />
                    </>
                  ) : null}
                  <Chatbox
                    ref={chatboxRef}
                    onControllerChange={handleChatboxControllerChange}
                    key={chatCacheKey}
                    testIdPrefix={`chat-composer-project-pane-${project.key}-workspace-${project.displayWorkspace?.key ?? 'none'}-session-${effectiveSession?.id ?? 'new-task'}`}
                    cacheKey={chatCacheKey}
                    btnType={btnType}
                    onSend={handleSend}
                    sendDisabled={false}

                    enqueueOptimistic={
                      effectiveSession
                        ? (msg, ts) => {
                            // Skip optimistic bubble when agent is running —
                            // the message will go into the queue directly,
                            // avoiding a flash-then-retract visual glitch.
                            if (
                              effectiveSession.status === 'running' ||
                              effectiveSession.lastTurn?.wip === true
                            ) {
                              return undefined;
                            }
                            return effectiveSession.enqueueOptimisticSend(msg, ts);
                          }
                        : undefined
                    }
                    onStop={handleStop}
                    project={project}
                    workspace={project.displayWorkspace}
                    placeholder={
                      t`What would you like Verdent to work on? Use @ to add context.`
                    }
                    telemetrySession={effectiveSession}
                    queueCount={effectiveSession?.messageQueue.count ?? 0}
                    isQueueEditing={effectiveSession?.messageQueue.isEditing ?? false}
                    onCancelQueueEdit={handleCancelQueueEdit}
                    showMultiModelToggle={
                      !activeSession &&
                      (appController.featureFlags?.multiModel ||
                        appController.user.isMultiModelEligible)
                    }
                    isMultiModelChild={
                      !!project.activeMultiModelGroup && !!project.multiModelDisplaySessionId
                    }
                    modeLocked={isLongRunModeLocked}
                    enablePlanModeShortcut
                    chatboxData={
                      effectiveSession?.chatboxData ??
                      (project.activeWorkspace.newTaskDraft ??= new ChatboxData({
                        ignorePersistedManualSelection: true,
                      }))
                    }
                  />
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

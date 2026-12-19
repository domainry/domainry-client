import { workspaceContainerRegistry } from '@/services/WorkspaceContainerRegistry';
import styled from '@emotion/styled';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import dayjs from 'dayjs';
import { observer } from 'mobx-react-lite';
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { appViewModel } from '@/components/AppViewModel';
import { ChatMessageContext } from '@/components/ChatMessage/context/ChatMessageContext';
import { markdownComponents } from '@/components/MarkdownComponents';
import { previewMarkdownComponents } from '@/components/PreviewMarkdownComponents';
import { PlanEditorInput } from '@/services/editor/PlanEditorInput';

import {
  CheckIcon,
  CopyAIcon,
  DocumentIcon,
  DownloadPlanWindowIcon,
  EditPlanWindowIcon,
  ExpandLargeWindowIcon,
  MoreIcon,
  RollbackLineIcon,
} from '@verdent/design/icons';
import { Button, IconButton, Tooltip } from '@verdent/design/v2';
import {
  formatLegacyPlanFileName,
  formatPlanFileName,
  joinPath,
  sanitizeFileName,
} from '@verdent/shared/utils';

import { useChatTurnItem } from '@/components/ChatMessage/context/ChatTurnItemContenxt';
import { useChatMessageContext } from '@/components/ChatMessage/hooks/useChatMessageContext';
import { useStreamAutoScroll } from '@/components/ChatMessage/hooks/useStreamAutoScroll';
import { HoverModelConfigPopover } from '@/components/HoverModelConfigPopover';
import { useMemoizedFn } from 'ahooks';
import { RestoreCheckpointCard } from '../../../cards/RestoreCheckpointCard';
import { StreamingMarkdownWithBlocks } from '../../assistant-message/StreamingMarkdown';
import { useSplitStreamingText } from '../../assistant-message/useSplitStreamingText';
import { SolidExpandableWithHeader } from '../../common/SolidExpandableWithHeader';
import { ToolPropsForName } from '../../hooks/helpers';
import { normalizePlanMarkdownContent } from './normalizePlanMarkdownContent';

const PlanContainer = styled.div`
  position: relative;
  container-type: inline-size;
`;

const PlanCard = styled(SolidExpandableWithHeader)`
  --plan-bar-height: 44px;

  > div {
    border-radius: 12px;
  }
`;

const HeaderActions = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
`;

const PlanContent = styled.div`
  max-height: 322px;
  overflow-y: auto;
  padding: 0 12px 12px;
  border-top: 0.5px solid var(--color-border-clear-10-6-v2);
  font-size: 14px;
  line-height: 22px;

  p,
  li,
  table,
  th,
  td,
  code,
  pre {
    font-size: 14px;
    line-height: 22px;
  }

  h1 {
    margin: 20px 0 10px;
    font-size: 18px;
    font-weight: 600;
    line-height: 1.45;
  }

  h2 {
    margin: 18px 0 10px;
    font-size: 16px;
    font-weight: 600;
    line-height: 1.5;
  }

  h3,
  h4,
  h5,
  h6 {
    margin: 14px 0 8px;
    font-size: 14px;
    font-weight: 600;
    line-height: 1.6;
  }
`;

const PlanFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: var(--plan-bar-height);
  padding: 8px 12px;
  border-top: 0.5px solid var(--color-border-clear-10-6-v2);
`;

const PlanFooterLeft = styled.div`
  display: flex;
  flex: 1;
  align-items: center;
`;

const PlanFooterRight = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const FooterAction = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-black-clear-85-v2);
  font-size: 14px;
  font-weight: 400;
  line-height: 20px;
  cursor: pointer;

  svg {
    flex-shrink: 0;
  }

  &:focus-visible {
    outline: 2px solid var(--color-black-clear-15-v2);
    outline-offset: 2px;
  }
`;

const planMarkdownComponents = {
  ...previewMarkdownComponents,
  table: markdownComponents.table,
  thead: markdownComponents.thead,
  tbody: markdownComponents.tbody,
  th: markdownComponents.th,
  td: markdownComponents.td,
  a: markdownComponents.a,
};

const PlanTool: React.FC<ToolPropsForName<'submit_plan'>> = observer(({ tool }) => {
  useLingui();
  const context = useContext(ChatMessageContext);
  const { session } = useChatMessageContext();
  const turn = useChatTurnItem();
  const chatboxRef = context?.chatboxRef;
  const controlCheckpoint = turn.controlCheckpoints?.[tool.id];
  const isBeforeForkPoint = !!session?.parentSessionId && !!turn.isBeforeForkPoint;
  const [isCopySuccess, setIsCopySuccess] = useState(false);
  const [isSaveSuccess, setIsSaveSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showRestoreCard, setShowRestoreCard] = useState(false);
  const hasUserResponse = tool.userResponse !== undefined;
  const [isExpanded, setIsExpanded] = useState(!hasUserResponse);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const title = tool.toolInput?.title ?? t`Plan`;
  const baseContent = tool.toolInput?.content ?? tool.toolInput?.plan ?? '';
  const responseContent = tool.userResponse?.content;
  const draftContent = session?.getPlanDraft(tool.id);
  const content = hasUserResponse
    ? (responseContent ?? baseContent)
    : (draftContent ?? baseContent);
  const isStreaming = tool.toolStatus === 'streaming';
  const normalizedContent = useMemo(
    () => normalizePlanMarkdownContent(content),
    [content],
  );
  const { committedBlocks, streamingContent } = useSplitStreamingText(
    normalizedContent,
    isStreaming,
  );
  const planScrollerId = `plan-scroller-${tool.id}`;

  useStreamAutoScroll({
    nodeScrollerId: planScrollerId,
    initialized: !!content,
    streaming: isStreaming,
  });
  const hasAutoSavedRef = useRef(false);
  useEffect(() => {
    if (hasAutoSavedRef.current || isStreaming || !baseContent || !context) return;
    hasAutoSavedRef.current = true;
  }, [isStreaming, baseContent, context, session?.projectId, tool.id, title]);

  // Compute locally from tool/turn (plain objects) to avoid MobX tracking session.chatTurns
  const canApprovePlan =
    tool.toolName === 'submit_plan' &&
    tool.userPendingStatus !== 'done' &&
    tool.toolStatus !== 'streaming' &&
    !turn.wip &&
    session?.status !== 'running';

  const planFilePath = useMemo(() => {
    if (!session || !context) return null;
    const workspaceId = context.workspace.id;
    const sanitizedTitle = sanitizeFileName(title || 'plan');
    const fileName = formatPlanFileName(session.id, tool.id, sanitizedTitle);
    return joinPath(`${session.projectId}`, workspaceId, fileName);
  }, [session, context, tool.id, title]);

  const legacyPlanFilePath = useMemo(() => {
    if (!session || !context) return null;
    const workspaceId = context.workspace.id;
    const fileName = formatLegacyPlanFileName(session.id, tool.id, title || 'plan');
    return joinPath(`${session.projectId}`, workspaceId, fileName);
  }, [session, context, tool.id, title]);

  const openPlanTab = useCallback(async () => {
    if (!session || !context) return;

    const layout = context.workspace.layout;
    const workspaceId = context.workspace.id;
    const editable = !hasUserResponse && canApprovePlan;

    await layout.openPlanEditorTab({
      toolReqId: tool.id,
      sessionId: session.id,
      markdown: content,
      editable,
      title,
      projectId: session.projectId,
      projectSource: context.project.sourceKind,
      workingDir: session.workingDir,
      workspaceId,
      workspaceKey: context.workspace.key,
    });
  }, [session, context, tool.id, title, content, hasUserResponse, canApprovePlan]);

  const prevIsStreamingRef = useRef(isStreaming);
  const hasAutoOpenedRef = useRef(false);

  useEffect(() => {
    const wasStreaming = prevIsStreamingRef.current;
    prevIsStreamingRef.current = isStreaming;

    if (wasStreaming && !isStreaming && !hasAutoOpenedRef.current && !hasUserResponse && content) {
      hasAutoOpenedRef.current = true;
      void openPlanTab();
    }
  }, [isStreaming, hasUserResponse, content, openPlanTab]);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(content);
      setIsCopySuccess(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setIsCopySuccess(false), 1500);
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  }, [content]);

  const handleSave = useCallback(async () => {
    if (!session || !context) return;

    const sanitizedTitle = sanitizeFileName(title) || 'plan';
    const ts = dayjs().format('MMDDHHmm');
    const fileName = `${sanitizedTitle}-${ts}.plan.md`;
    const dirPath = joinPath(session.workingDir, '.verdent', 'plans');
    const filePath = joinPath(dirPath, fileName);

    try {
      await context.project.transport.file.createDirectory(session.projectId, dirPath);
      await context.project.transport.file.writeFile(session.projectId, filePath, content);
      setIsSaveSuccess(true);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => setIsSaveSuccess(false), 1500);
      // Open the saved file in a new tab
      const workspaceId = context.workspace.id;
      const services = workspaceContainerRegistry.get(context.workspace.key);
      if (services) {
        await services.editorService.openFile(filePath, 'default');
      }
    } catch (error) {
      console.error('Failed to save plan:', error);
      appViewModel.showErrorToast(t`Failed to save plan`, error);
    }
  }, [session, context, title, content]);

  const handleOpenPlanWindow = useCallback(() => {
    void openPlanTab();
  }, [openPlanTab]);

  const handleApprove = useMemoizedFn(async () => {
    if (!session || !context || !chatboxRef?.current || isSubmitting) return;

    setIsSubmitting(true);
    try {
      session.syncPlanToChatbox();

      let submitContent: string | undefined = baseContent;
      if (planFilePath) {
        let fileContent = await context.project.transport.file.readTempFile(planFilePath);
        if (!fileContent && legacyPlanFilePath && legacyPlanFilePath !== planFilePath) {
          fileContent = await context.project.transport.file.readTempFile(legacyPlanFilePath);
        }
        if (fileContent && fileContent !== baseContent) {
          submitContent = fileContent;
        }
      }
      await session.approvePlan(tool.id, submitContent);

      if (context) {
        const workspaceId = context.workspace.id;
        const services = workspaceContainerRegistry.get(context.workspace.key);
        if (services) {
          const defaultGroup = services.editorService.getOrCreateGroup('default');
          const finalContent = submitContent ?? baseContent;
          const tempInput = new PlanEditorInput({
            toolReqId: tool.id,
            sessionId: session.id,
            markdown: finalContent,
            editable: true,
            title,
            projectId: session.projectId,
            projectSource: context.project.sourceKind,
            workingDir: session.workingDir,
            workspaceId,
          });
          const existingTab = defaultGroup.tabs.find(tab => tab.input.matches(tempInput));
          if (
            existingTab &&
            existingTab.input instanceof PlanEditorInput &&
            existingTab.input.editable
          ) {
            const viewOnlyInput = new PlanEditorInput({
              toolReqId: tool.id,
              sessionId: session.id,
              markdown: finalContent,
              editable: false,
              title,
              projectId: session.projectId,
              projectSource: context.project.sourceKind,
              workingDir: session.workingDir,
              workspaceId,
            });
            defaultGroup.replaceEditor(existingTab.input, viewOnlyInput);
          }
        }
      }
    } catch (error) {
      appViewModel.showErrorToast(t`Failed to run plan`, error);
    } finally {
      setIsSubmitting(false);
    }
  });

  const handleRollback = useMemoizedFn(() => {
    if (!controlCheckpoint || !session || !context) return;
    setShowRestoreCard(true);
  });

  const confirmRollback = useMemoizedFn(async () => {
    if (!controlCheckpoint || !session || !context) return;

    try {
      await session.reloadHistoryFromBaseline(async () => {
        const result = await context.project.transport.checkpoints.restoreCheckpoint(
          session.id,
          controlCheckpoint.checkpointId,
          controlCheckpoint.messageId,
        );

        if (result?.drafts) {
          for (const draft of result.drafts) {
            session.setPlanDraft(draft.toolUseId, draft.content);
          }
        }
      });
    } catch (error) {
      appViewModel.showErrorToast(t`Failed to rollback checkpoint`, error);
    } finally {
      setShowRestoreCard(false);
    }
  });

  const headerActions = (
    <HeaderActions onClick={event => event.stopPropagation()}>
      <IconButton
        icon={
          isSaveSuccess ? (
            <CheckIcon size={14} className='text-status-success-success-v2' />
          ) : (
            <DownloadPlanWindowIcon size={14} />
          )
        }
        size={24}
        tooltip={t`Save to workspace`}
        onPress={handleSave}
        className='text-black-clear-45-v2'
      />
      <IconButton
        icon={
          isCopySuccess ? (
            <CheckIcon size={14} className='text-status-success-success-v2' />
          ) : (
            <CopyAIcon size={14} />
          )
        }
        size={24}
        tooltip={t`Copy`}
        onPress={handleCopy}
        className='text-black-clear-45-v2'
      />
      {!isStreaming && (
        <IconButton
          icon={<ExpandLargeWindowIcon size={14} />}
          size={24}
          tooltip={t`Fullscreen`}
          onPress={handleOpenPlanWindow}
          className='text-black-clear-45-v2'
        />
      )}
    </HeaderActions>
  );

  const footerContent = (
    <PlanFooter>
      <PlanFooterLeft>
        {!hasUserResponse && !isStreaming && canApprovePlan && (
          <FooterAction type='button' onClick={handleOpenPlanWindow}>
            <EditPlanWindowIcon size={16} />
            <Trans>Edit</Trans>
          </FooterAction>
        )}
        {hasUserResponse && controlCheckpoint && !isBeforeForkPoint && (
          <Tooltip content={t`Rollback to the state before this plan was approved`}>
            <FooterAction type='button' onClick={handleRollback}>
              <RollbackLineIcon size={16} />
              <Trans>Rollback</Trans>
            </FooterAction>
          </Tooltip>
        )}
      </PlanFooterLeft>
      <PlanFooterRight>
        {hasUserResponse || (!isStreaming && !canApprovePlan) ? (
          <Button
            variant='primary'
            size={28}
            className='!font-normal [&_*]:!font-normal'
            onPress={handleOpenPlanWindow}
          >
            <Trans>View</Trans>
          </Button>
        ) : isSubmitting ? (
          <Button
            variant='primary'
            size={28}
            className='!font-normal [&_*]:!font-normal'
            onPress={handleApprove}
            isDisabled={!canApprovePlan}
          >
            <Trans>Running…</Trans>
          </Button>
        ) : (
          <div className='flex h-7 items-center overflow-hidden rounded-[8px] bg-transparent'>
            <Button
              variant='primary'
              size={28}
              className='!rounded-r-none !font-normal [&_*]:!font-normal'
              isDisabled={!canApprovePlan}
              onPress={handleApprove}
            >
              <Trans>Build</Trans>
            </Button>
            <div
              className={`h-4 w-[0.5px] shrink-0 bg-white-clear-15-v2 ${
                canApprovePlan ? '' : 'opacity-45'
              }`}
            />
            <HoverModelConfigPopover
              placement='bottom'
              chatboxData={session.getPlanChatboxData()}
            >
              <Button
                variant='primary'
                size={28}
                className='!h-7 !w-7 !min-w-0 !rounded-none !px-0 !py-0 !font-normal [&_*]:!font-normal'
                isDisabled={!canApprovePlan}
                aria-label={t`Select model`}
              >
                <MoreIcon size={18} />
              </Button>
            </HoverModelConfigPopover>
          </div>
        )}
      </PlanFooterRight>
    </PlanFooter>
  );

  return (
    <div className='flex flex-col gap-2'>
      <PlanContainer>
        <PlanCard
          icon={<DocumentIcon size={16} />}
          iconSize={16}
          headerClassName='min-h-[var(--plan-bar-height)] !px-3 !py-2'
          labelClassName='!text-[14px] !font-[400] !leading-5 !text-black-clear-85-v2'
          isLoading={isStreaming}
          label={
            <Tooltip content={title}>
              <span className='block truncate'>{title}</span>
            </Tooltip>
          }
          suffix={headerActions}
          isExpanded={isExpanded}
          onExpandChange={setIsExpanded}
          footer={footerContent}
        >
          <PlanContent id={planScrollerId}>
            <div data-text-selectable='true'>
              {content ? (
                <StreamingMarkdownWithBlocks
                  committedBlocks={committedBlocks}
                  streamingContent={streamingContent}
                  components={planMarkdownComponents}
                />
              ) : (
                <div className='py-2.5 text-[14px] italic text-black-clear-65-v2'>
                  <Trans>Waiting for plan content…</Trans>
                </div>
              )}
            </div>
          </PlanContent>
        </PlanCard>
      </PlanContainer>

      {showRestoreCard && controlCheckpoint && (
        <RestoreCheckpointCard
          sessionId={session.id}
          checkpointId={controlCheckpoint.checkpointId}
          onConfirm={confirmRollback}
          onCancel={() => setShowRestoreCard(false)}
        />
      )}
    </div>
  );
});

export default PlanTool;

import { t } from '@lingui/core/macro';
import { RollbackLineIcon } from '@verdent/design/icons';
import { IconButton, Tooltip } from '@verdent/design/v2';
import type { QueuedMessage } from '@verdent/shared';
import React, { useEffect, useRef, useState } from 'react';
import { logQueueRenderSnapshot } from '@/components/Chatbox/MessageQueue/logQueueRenderSnapshot';
import { useChatMessageContext } from '@/components/ChatMessage/hooks/useChatMessageContext';
import { openUrlInPreview } from '@/components/MobileHtmlPreview/openUrlInPreview';
import { EditorController } from '@/components/RichTextEditor';
import { useOwnedEditorController } from '@/components/RichTextEditor/useOwnedEditorController';
import { MessageQueueModel } from '@/models/MessageQueueModel';
import { stripGatewayPrefix } from '@/utils/parseGatewayHeader';
import { shouldShowQueuedMessageUnsentDot } from './queuedMessageDot';
import { AssistantTurnHeader } from './assistant-message/AssistantTurnHeader';
import { UserMessage } from './user-message/UserMessage';

interface QueuedMessageItemProps {
  testIdPrefix: string;
  item: QueuedMessage;
  isSessionIdle: boolean;
  hasPendingPickup: boolean;
  onSendNow: (id: string) => void;
  onRecall?: (id: string) => void;
}

export const QueuedMessageItem = React.memo<QueuedMessageItemProps>(
  ({ testIdPrefix, item, isSessionIdle, hasPendingPickup, onSendNow, onRecall }) => {
    const {
      project,
      session,
      managerMode,
      managerSession,
      telemetryPage,
      workspace,
      openUrlPreview,
    } = useChatMessageContext();
    const editorController = useOwnedEditorController(
      () =>
        new EditorController({
          readonly: true,
          projectId: project.id,
          useMessage: stripGatewayPrefix(item.message),
          onOpenMessageLink: href =>
            (openUrlPreview ?? openUrlInPreview)({
              url: href,
              projectRef: project.ref,
              workspacePath: workspace.path,
            }),
          extensions: {
            slashCommand: { enable: true, getProjectCommandsDir: () => '' },
            mention: {
              enable: true,
              context: { getWorkingDir: () => '', getProjectId: () => project.id },
            },
          },
        }),
      [item.id, item.message, openUrlPreview, project.key, workspace.path],
    );

    const queueRenderSignature = `${item.id}:${item.status}`;
    const queuedMessageTestId = `${testIdPrefix}-item-${item.id}`;
    const lastQueueRenderSignature = useRef<string | null>(null);

    useEffect(() => {
      if (lastQueueRenderSignature.current === queueRenderSignature) return;
      lastQueueRenderSignature.current = queueRenderSignature;

      logQueueRenderSnapshot({
        context: {
          renderSurface: 'inline_queue_item',
          sessionId: session.id,
          page: telemetryPage,
          managerMode: managerMode === true,
          gatewayChannelId: session.gatewayChannelId,
          selectedChannel: managerSession?.selectedGatewayChannel
            ? {
                channelId: managerSession.selectedGatewayChannel.channelId,
                conversationId: managerSession.selectedGatewayChannel.conversationId,
                channelType: managerSession.selectedGatewayChannel.channelType,
                target: managerSession.selectedGatewayChannel.target,
              }
            : null,
        },
        messages: [item],
      });
    }, [
      item,
      managerMode,
      managerSession?.selectedGatewayChannel,
      queueRenderSignature,
      session.gatewayChannelId,
      session.id,
      telemetryPage,
    ]);

    useEffect(() => {
      if (!editorController) return;

      let cancelled = false;

      const restoreQueuedImages = async () => {
        const attachedImages = MessageQueueModel.convertToAttachedImages(item.images, item.id);

        if (attachedImages.length === 0) {
          editorController.imageAttachmentController.clearImages();
          return;
        }

        const imagesNeedingRestore = attachedImages.filter(img => !img.file && img.urlPath);
        if (imagesNeedingRestore.length === 0) {
          editorController.imageAttachmentController.setImages(attachedImages);
          return;
        }

        await editorController.imageAttachmentController.restoreImagesFromPath(
          imagesNeedingRestore,
          project.id,
        );

        if (cancelled) {
          return;
        }

        const restoredImages = editorController.imageAttachmentController.getAttachedImages();
        const restoredImagesMap = new Map(restoredImages.map(image => [image.id, image]));

        editorController.imageAttachmentController.setImages(
          attachedImages.map(image => restoredImagesMap.get(image.id) ?? image),
        );
      };

      void restoreQueuedImages();

      return () => {
        cancelled = true;
      };
    }, [editorController, item.id, item.images, project.id]);

    // Delay showing the red dot for failed queue items so normal auto-pickup
    // states (pending/sending) don't look like user-visible send failures.
    const [showDot, setShowDot] = useState(false);
    const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    useEffect(() => {
      if (shouldShowQueuedMessageUnsentDot(item.status, isSessionIdle, hasPendingPickup)) {
        timerRef.current = setTimeout(() => setShowDot(true), 500);
      } else {
        setShowDot(false);
      }
      return () => clearTimeout(timerRef.current);
    }, [isSessionIdle, hasPendingPickup, item.status]);

    if (!editorController) return null;

    return (
      <div
        className='w-full flex flex-col items-end gap-1'
        data-testid={queuedMessageTestId}
        data-queue-status={item.status}
      >
        <div className='flex justify-end items-center gap-2 w-full'>
          <Tooltip content={t`Message not sent yet`} placement='left' closeDelay={0}>
            <button
              type='button'
              className={`shrink-0 w-2 h-2 rounded-full bg-red-500 cursor-pointer hover:scale-125 transition-transform ${showDot ? 'visible' : 'invisible'}`}
              onClick={() => onSendNow(item.id)}
              aria-label={t`Message not sent yet`}
              data-testid={`${queuedMessageTestId}-send`}
            />
          </Tooltip>
          <div className='max-w-[90%]'>
            <UserMessage
              controller={editorController}
              className='message-link-presentation-queued'
            />
          </div>
        </div>
        {onRecall && (
          <IconButton
            tooltip={t`Rollback chat to this point`}
            onPress={() => onRecall(item.id)}
            icon={<RollbackLineIcon size={12} />}
            size='sm'
            data-testid={`${queuedMessageTestId}-recall`}
          />
        )}
        {item.status === 'sending' && (
          <div className='flex w-full justify-start pt-2' data-queued-assistant-header>
            <AssistantTurnHeader agentModel={item.message.agentModel} isActivelyStreaming />
          </div>
        )}
      </div>
    );
  },
);

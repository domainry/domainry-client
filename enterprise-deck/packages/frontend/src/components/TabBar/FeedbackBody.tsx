import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { ClosureIcon, FeedbackIcon } from '@verdent/design/icons';
import { IconButton, Textarea } from '@verdent/design/v2';
import { useCreation } from 'ahooks';
import { observer } from 'mobx-react-lite';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';

import { toastController } from '@/components/Toast';
import { SUPPORTED_IMAGE_TYPES, SUPPORTED_VIDEO_TYPES } from '@/constants/dndPolicy';

import { viewportStore } from '@/utils/viewport';

import { appController } from '../../models/AppController';
import { ipcService } from '../../services/IPCService';
import { ImageAttachmentController, ImageAttachmentView } from '../RichTextEditor';
import { shouldRemoveLastFeedbackAttachment } from './feedbackAttachmentKeyboard';
import { getFeedbackDraft, saveFeedbackDraft } from './feedbackDraftStore';
import { FeedbackFooter } from './FeedbackFooter';
import type { FeedbackSessionContext } from './feedbackSessionContext';
import { uploadCheckpointWithProgress } from './feedbackUploadCheckpoint';
import { logFeedbackDisplay, logFeedbackSubmit } from './logFeedback';

interface FeedbackBodyProps {
  /** Immutable route/session context captured when the feedback UI opens. */
  sessionContext: FeedbackSessionContext;
  /** Called whenever the body wants to dismiss its host container. */
  onClose: () => void;
  /** Skip the inline header (mobile sheet provides its own title + close). */
  hideHeader?: boolean;
  /** Use the centered modal treatment without changing feedback behavior. */
  appearance?: 'popover' | 'dialog';
}

export const FeedbackBody = observer(function FeedbackBody({
  sessionContext,
  onClose,
  hideHeader = false,
  appearance = 'popover',
}: FeedbackBodyProps) {
  const [withCheckpoint, setWithCheckpoint] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [initialDraft] = useState(() => getFeedbackDraft(sessionContext.scopeKey));
  const [messageContent, setMessageContent] = useState(() => initialDraft?.content ?? '');
  const messageContentRef = useRef(messageContent);
  messageContentRef.current = messageContent;
  const imageAttachmentController = useCreation(
    () => new ImageAttachmentController({ skipGifCompression: true, allowVideo: true }),
    [],
  );

  useEffect(() => {
    logFeedbackDisplay();
    if (initialDraft?.images.length) {
      imageAttachmentController.setImages(initialDraft.images);
    }
    textareaRef.current?.focus();
    return () => {
      const content = messageContentRef.current;
      const images = imageAttachmentController.getAttachedImages();
      saveFeedbackDraft(
        sessionContext.scopeKey,
        content.trim() || images.length > 0 ? { content, images } : null,
      );
    };
  }, [imageAttachmentController, initialDraft, sessionContext.scopeKey]);

  const hasAttachments = !imageAttachmentController.isEmpty;
  // Deck (desktop) has no apiOrigin; the "Add images" upload entry is web/cloud only.
  const canAddAttachments = appController.hasInternalAccess && Boolean(false);
  const attachmentCount = imageAttachmentController.attachedImages.length;
  const maxAttachmentCount = imageAttachmentController.maxCount;
  const isPreparingImages =
    imageAttachmentController.compressionProgress.size > 0 ||
    imageAttachmentController.hasPendingUploads;
  const canIncludeLogs = sessionContext.isContextReady && Boolean(sessionContext.sessionId);
  const canSubmit =
    !isSubmitting &&
    !isPreparingImages &&
    (messageContent.trim().length > 0 || hasAttachments);
  const isDialog = appearance === 'dialog';

  const handleAddImages = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleMessageChange = useCallback((value: string) => {
    messageContentRef.current = value;
    setMessageContent(value);
  }, []);

  const handleImageInputChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.currentTarget.files ?? []);
      event.currentTarget.value = '';
      if (files.length === 0) return;
      await imageAttachmentController.handleFilesSelected(files);
    },
    [imageAttachmentController],
  );

  const handlePaste = useCallback(
    (event: ClipboardEvent<HTMLInputElement>) => {
      const files = Array.from(event.clipboardData.files);
      if (files.length === 0) return;
      if (!event.clipboardData.getData('text/plain')) event.preventDefault();
      void imageAttachmentController.handleFilesSelected(files);
    },
    [imageAttachmentController],
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      const textarea = event.currentTarget;
      if (
        !shouldRemoveLastFeedbackAttachment({
          key: event.key,
          isComposing: event.nativeEvent.isComposing,
          value: textarea.value,
          selectionStart: textarea.selectionStart,
          selectionEnd: textarea.selectionEnd,
        })
      ) {
        return;
      }
      if (imageAttachmentController.removeLastImageAttachment()) {
        event.preventDefault();
      }
    },
    [imageAttachmentController],
  );

  const handleSubmit = async () => {
    const images = imageAttachmentController.getAttachedImages();
    if (!messageContent.trim() && images.length === 0) return;

    setIsSubmitting(true);
    try {
      const shouldUpload = withCheckpoint && appController.hasInternalAccess && canIncludeLogs;
      logFeedbackSubmit({ imgs: images.map(i => i.urlPath || ''), text: messageContent });

      const imagesBuffer = await Promise.all(
        images
          .filter(i => i.file)
          .map(async image => ({
            type: image.type,
            data: new Uint8Array(await image.file!.arrayBuffer()),
          })),
      );
      const feedbackParams = {
        userKey: '',
        content: messageContent,
        sessionId: sessionContext.sessionId,
        parentSessionId: sessionContext.parentSessionId,
        isManager: sessionContext.isManager,
        traceContext: sessionContext.traceContext,
        turnConvIdSeed: sessionContext.turnConvIdSeed,
        images: imagesBuffer,
        model: sessionContext.model,
      };
        await ipcService.user.feedback({
          ...feedbackParams,
          logInfo: sessionContext.logInfo,
        });

      messageContentRef.current = '';
      setMessageContent('');
      imageAttachmentController.clearImages();
      saveFeedbackDraft(sessionContext.scopeKey, null);
      onClose();
      setWithCheckpoint(false);
      toastController.success({ title: t`Feedback submitted` });

      // Manager 场景不上传 checkpoint diff，仅 worker session 才上传（即使用户勾选了也跳过）
      if (shouldUpload && !sessionContext.isManager)
        await uploadCheckpointWithProgress({
          messageContent,
          imagesBuffer,
          sessionId: sessionContext.sessionId,
          workingDir: sessionContext.workspace,
        });
    } catch (error) {
      console.error(error);
      toastController.error({ title: t`Feedback submission failed` });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className={
        isDialog
          ? 'relative flex flex-col gap-4 p-6 text-[14px]'
          : viewportStore.isMobile
          ? 'flex flex-col text-[14px]'
          : 'flex flex-col gap-[6px] overflow-hidden rounded-[12px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 p-[6px] shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px]'
      }
    >
      {!hideHeader && (
        <div
          className={`flex shrink-0 items-center justify-between ${
            isDialog
              ? ''
              : viewportStore.isMobile
                ? 'h-[36px] px-[8px]'
                : 'h-[28px] px-[6px]'
          }`}
        >
          <div className='flex items-center gap-[4px]'>
            {!isDialog ? (
              <FeedbackIcon size={16} className='text-black-clear-85-v2' />
            ) : null}
            <span
              className={
                isDialog
                  ? 'text-[16px] font-medium leading-6 text-black-clear-85-v2'
                  : 'text-[12px] font-medium leading-[18px] text-black-clear-85-v2'
              }
            >
              <Trans>Feedback</Trans>
            </span>
          </div>
          <IconButton
            size='sm'
            className={
              isDialog
                ? 'absolute right-3 top-3 !size-8 rounded-[6px] data-[hover=true]:bg-black-clear-4-v2'
                : '!size-6 rounded-[6px] data-[hover=true]:bg-black-clear-4-v2'
            }
            icon={
              <ClosureIcon
                size={isDialog ? 16 : 14}
                className='text-black-clear-65-v2'
              />
            }
            tooltip={t`Close`}
            onPress={onClose}
          />
        </div>
      )}
      <div
        className={
          isDialog
            ? ''
            : hideHeader
            ? 'px-[8px] pt-[8px]'
            : viewportStore.isMobile
              ? 'px-[8px]'
              : 'px-[6px]'
        }
      >
        <Textarea
          ref={textareaRef}
          aria-label={t`Feedback`}
          value={messageContent}
          onValueChange={handleMessageChange}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={
            hasAttachments
              ? undefined
              : t`We'd love to hear your feedback. Images can be pasted directly if needed`
          }
          startContent={
            hasAttachments ? (
              <ImageAttachmentView
                controller={imageAttachmentController}
                className='w-full pb-[8px]'
              />
            ) : undefined
          }
          minRows={5}
          maxRows={12}
          classNames={{
            inputWrapper: isDialog
              ? '!h-24 !min-h-24 !max-h-24 !overflow-y-auto !rounded-[8px]'
              : '!max-h-[240px] !overflow-y-auto !rounded-[6px]',
            innerWrapper: '!flex-col !items-stretch !gap-0',
            input: isDialog
              ? '!min-h-[74px] !px-0 !text-[14px] !leading-[22px]'
              : viewportStore.isMobile
              ? '!min-h-[74px] !px-0 !text-[14px] !leading-[22px]'
              : '!min-h-[74px] !px-0 !text-[12px] !leading-[18px]',
          }}
        />
      </div>
      <FeedbackFooter
        withCheckpoint={withCheckpoint}
        onToggleCheckpoint={() => setWithCheckpoint(!withCheckpoint)}
        canIncludeLogs={canIncludeLogs}
        isSubmitting={isSubmitting}
        canSubmit={canSubmit}
        canAddAttachments={canAddAttachments}
        attachmentCount={attachmentCount}
        maxAttachmentCount={maxAttachmentCount}
        onAddImages={handleAddImages}
        onSubmit={handleSubmit}
        appearance={appearance}
      />
      {canAddAttachments && (
        <input
          ref={fileInputRef}
          type='file'
          accept={[...SUPPORTED_IMAGE_TYPES, ...SUPPORTED_VIDEO_TYPES].join(',')}
          multiple
          className='hidden'
          onChange={handleImageInputChange}
        />
      )}
    </div>
  );
});

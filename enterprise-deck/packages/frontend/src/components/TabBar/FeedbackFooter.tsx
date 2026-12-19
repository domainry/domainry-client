import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { HintiLineIcon, NotSelectedIcon, SelectedOkIcon } from '@verdent/design/icons';
import { Button, Tooltip } from '@verdent/design/v2';
import { ImagePlus } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';

import { viewportStore } from '@/utils/viewport';

import { appController } from '../../models/AppController';

// ---------------------------------------------------------------------------
// FeedbackFooter — `with logs` toggle + Submit 按钮。
// 抽出来仅为让 FeedbackBody 控制在 140 行内。
// ---------------------------------------------------------------------------

interface Props {
  withCheckpoint: boolean;
  onToggleCheckpoint: () => void;
  canIncludeLogs: boolean;
  isSubmitting: boolean;
  canSubmit: boolean;
  canAddAttachments: boolean;
  attachmentCount: number;
  maxAttachmentCount: number;
  onAddImages: () => void;
  onSubmit: () => void;
  appearance?: 'popover' | 'dialog';
}

export const FeedbackFooter = observer(function FeedbackFooter({
  withCheckpoint,
  onToggleCheckpoint,
  canIncludeLogs,
  isSubmitting,
  canSubmit,
  canAddAttachments,
  attachmentCount,
  maxAttachmentCount,
  onAddImages,
  onSubmit,
  appearance = 'popover',
}: Props) {
  const isMobile = viewportStore.isMobile;
  const isDialog = appearance === 'dialog';
  const [tooltipPortalContainer, setTooltipPortalContainer] = useState<HTMLDivElement | null>(null);
  const canAddImages = canAddAttachments && !isSubmitting && attachmentCount < maxAttachmentCount;
  // Mobile design: stack toggle + full-width Submit; pad bottom so the button
  // sits comfortably above the home indicator.
  return (
    <div
      className={
        isDialog
          ? 'relative flex items-center justify-between'
          : isMobile
          ? 'flex flex-col gap-[16px] px-[8px] pt-[8px] pb-[16px]'
          : 'flex items-center justify-between p-[6px]'
      }
    >
      {isDialog ? (
        <div
          ref={setTooltipPortalContainer}
          className='pointer-events-none absolute inset-0'
        />
      ) : null}
      {appController.hasInternalAccess && canIncludeLogs ? (
        <div className='flex items-center gap-[2px]'>
          <div
            className='flex items-center gap-[6px] cursor-pointer'
            onClick={onToggleCheckpoint}
          >
            {withCheckpoint ? (
              <SelectedOkIcon size={14} className='text-black-clear-85-v2' />
            ) : (
              <NotSelectedIcon size={14} className='text-black-clear-25-v2' />
            )}
            <span
              className={
                isMobile
                  ? 'text-[14px] leading-[22px] text-black-clear-85-v2'
                  : 'text-[12px] leading-[18px] text-black-clear-85-v2'
              }
            >
              <Trans>with logs</Trans>
            </span>
          </div>
          <Tooltip
            content={t`Upload takes approximately 3-5 minutes`}
            placement='bottom'
            triggerClassName='relative z-10 inline-flex shrink-0 pointer-events-auto'
            classNames={{ base: '!z-[100002]' }}
            portalContainer={isDialog ? (tooltipPortalContainer ?? undefined) : undefined}
          >
            <button
              type='button'
              aria-label={t`Log upload duration`}
              className='flex size-5 cursor-pointer items-center justify-center rounded-[3px] pointer-events-auto hover:bg-black-clear-6-v2'
            >
              <HintiLineIcon size={12} className='text-black-clear-85-v2' />
            </button>
          </Tooltip>
        </div>
      ) : (
        !isMobile && <div />
      )}
      <div className={isMobile ? 'flex flex-col gap-[8px]' : 'flex items-center gap-[8px]'}>
        {canAddAttachments && !isDialog && (
          <button
            type='button'
            disabled={!canAddImages}
            onClick={onAddImages}
            className={
              isMobile
                ? 'flex h-[36px] w-full items-center justify-center gap-[6px] rounded-[4px] border border-black-clear-10-v2 bg-black-clear-4-v2 text-[14px] font-medium leading-[22px] text-black-clear-85-v2 transition-colors hover:bg-black-clear-6-v2 disabled:cursor-not-allowed disabled:opacity-45'
                : 'flex h-[28px] items-center justify-center gap-[5px] rounded-[4px] px-[8px] text-[12px] font-medium leading-[18px] text-black-clear-65-v2 transition-colors hover:bg-black-clear-4-v2 disabled:cursor-not-allowed disabled:opacity-45'
            }
          >
            <ImagePlus size={isMobile ? 16 : 14} />
            <span>
              <Trans>Add images</Trans>
            </span>
            {attachmentCount > 0 && (
              <span className='text-black-clear-45-v2'>
                {attachmentCount}/{maxAttachmentCount}
              </span>
            )}
          </button>
        )}
        <Button
          size={isMobile ? 'md' : 'sm'}
          variant='primary'
          onPress={onSubmit}
          isLoading={isSubmitting}
          isDisabled={!canSubmit}
          className={isMobile ? 'w-full' : undefined}
        >
          <Trans>Submit</Trans>
        </Button>
      </div>
    </div>
  );
});

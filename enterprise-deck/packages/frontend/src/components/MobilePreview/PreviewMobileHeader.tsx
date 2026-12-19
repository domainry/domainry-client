import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { BackIcon, RefreshIcon } from '@verdent/design/icons';
import type { ReactNode } from 'react';
import { DeploymentDetailsMobileIcon } from './DeploymentDetailsMobileIcon';

interface PreviewMobileHeaderProps {
  onBack: () => void;
  onRefresh: () => void;
  /** Open the deployment overview (post-publish detail sheet). */
  onOpenOverview?: () => void;
  onPublish?: () => void;
  headerActions?: ReactNode;
  /**
   * Custom slot rendered in the publish position. When provided, takes
   * precedence over `onPublish` so callers can drop in a fully-wired
   * `<TitleBarPublishButton />` without re-implementing the publish flow.
   */
  publishSlot?: ReactNode;
  /** Disable refresh / overview when there is no published URL yet. */
  hasUrl: boolean;
  showRefresh?: boolean;
}

/** Header bar for the full-screen mobile preview (Figma 3602:40755). */
export function PreviewMobileHeader({
  onBack,
  onRefresh,
  onOpenOverview,
  onPublish,
  headerActions,
  publishSlot,
  hasUrl,
  showRefresh = true,
}: PreviewMobileHeaderProps) {
  useLingui();

  return (
    <div className='flex h-12 flex-none items-center gap-1 border-b border-black-clear-4-v2 px-4 py-2.5'>
      <div className='flex h-full shrink-0 items-center justify-start'>
        <button
          type='button'
          aria-label={t`Back`}
          onClick={onBack}
          className='flex h-7 items-center justify-center gap-1 rounded-[6px] border border-black-clear-6-v2 bg-black-clear-2-v2 p-[6px] text-black-clear-85-v2 shadow-[0_2px_4px_0_rgba(0,0,0,0.1)] hover:bg-black-clear-4-v2'
        >
          <BackIcon className='size-4' />
          <span className='text-[14px] font-medium leading-[22px]'>
            <Trans>Back</Trans>
          </span>
        </button>
      </div>
      <div className='flex h-full min-w-0 flex-1 items-center justify-end gap-3'>
        {showRefresh && (
          <button
            type='button'
            aria-label={t`Refresh`}
            onClick={onRefresh}
            disabled={!hasUrl}
            className='flex size-7 shrink-0 items-center justify-center rounded-[6px] bg-black-clear-4-v2 p-[6px] text-black-clear-65-v2 hover:bg-black-clear-6-v2 disabled:cursor-not-allowed disabled:opacity-45'
          >
            <RefreshIcon size={16} />
          </button>
        )}
        {headerActions}
        {onOpenOverview && (
          <button
            type='button'
            aria-label={t`Open deployment details`}
            onClick={onOpenOverview}
            disabled={!hasUrl}
            className='flex size-7 shrink-0 items-center justify-center rounded-[6px] bg-black-clear-4-v2 p-[6px] text-black-clear-65-v2 hover:bg-black-clear-6-v2 disabled:cursor-not-allowed disabled:opacity-45'
          >
            <DeploymentDetailsMobileIcon className='size-4 text-black-clear-65-v2' />
          </button>
        )}
        {publishSlot
          ? publishSlot
          : onPublish && (
              <button
                type='button'
                onClick={onPublish}
                className='inline-flex h-6 min-w-[48px] shrink-0 items-center justify-center rounded-[3px] bg-[#0cba8c] px-3 text-[12px] font-semibold text-white hover:bg-[#0aa87d]'
              >
                <Trans>Publish</Trans>
              </button>
            )}
      </div>
    </div>
  );
}

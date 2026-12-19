import { Trans } from '@lingui/react/macro';
import { Button } from '@verdent/design/v2';
import { useEffect } from 'react';

import type { ProjectTemplateSummary } from '../../types/projectTemplate';
import { buildTemplatePreviewUrl } from './templatePreviewUrl';

interface ProjectTemplatePreviewMobileSheetProps {
  isOpen: boolean;
  template: ProjectTemplateSummary;
  onClose: () => void;
  onUse: () => void;
}

/**
 * Mobile-only preview sheet (Figma 3425:8742).
 *
 * Layout (mobile, 375 baseline):
 *   - Sheet pinned to the bottom, top: 162 / radius: 16 / height: 650.
 *   - Header (title + description) sits above the preview area, mirroring
 *     the desktop modal so users keep the same context on mobile.
 *   - Inner padding 16px on left/right; preview area fills remaining height.
 *   - Footer with Cancel / Use template buttons (h-12, xl), 12px gap.
 *   - Bottom safe-area inset preserved for iPhone home indicator.
 */
export function ProjectTemplatePreviewMobileSheet({
  isOpen,
  template,
  onClose,
  onUse,
}: ProjectTemplatePreviewMobileSheetProps) {
  const url = template.templateUrl;
  const title = template.displayTitle ?? template.title;
  const description = template.displayDescription ?? template.description;

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  return (
    <div
      className={`fixed inset-0 z-[100] ${isOpen ? '' : 'pointer-events-none'}`}
      aria-hidden={!isOpen}
      role='presentation'
    >
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-black/45 transition-opacity duration-200 ${
          isOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />
      <div
        role='dialog'
        aria-modal='true'
        style={{
          // Figma: sheet starts at y=162 in a 812-tall artboard → ~80% of viewport.
          height: '80vh',
          transform: isOpen ? 'translateY(0)' : 'translateY(100%)',
          transition: 'transform 240ms cubic-bezier(0.32, 0.72, 0, 1)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
        className='absolute inset-x-0 bottom-0 flex flex-col rounded-t-[16px] bg-background-deck-overlay-modal-v2 shadow-[0_-12px_40px_rgba(0,0,0,0.25)]'
      >
        <div className='flex flex-none flex-col px-4 pt-4 pb-3'>
          <span className='truncate text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
            {title}
          </span>
          {description && (
            <span className='truncate text-[11px] leading-4 text-black-clear-55-v2'>
              {description}
            </span>
          )}
        </div>
        <div className='min-h-0 flex-1 px-4'>
          {url ? (
            <iframe
              src={buildTemplatePreviewUrl(url)}
              title={title}
              loading='lazy'
              sandbox='allow-scripts allow-same-origin allow-forms allow-popups'
              className='h-full w-full rounded-[8px] border-0 bg-black-clear-6-v2'
            />
          ) : (
            <div className='flex h-full w-full items-center justify-center rounded-[8px] bg-black-clear-6-v2 text-[13px] text-black-clear-45-v2'>
              <Trans>No preview URL available.</Trans>
            </div>
          )}
        </div>
        <div className='flex flex-none items-center gap-3 px-4 pt-4 pb-2'>
          <Button
            variant='secondary'
            size='lg'
            className='flex-1 font-medium'
            onClick={onClose}
          >
            <Trans>Cancel</Trans>
          </Button>
          <Button
            variant='brand'
            size='lg'
            className='flex-1 font-medium dark:text-white/85'
            onClick={onUse}
          >
            <Trans>Use template</Trans>
          </Button>
        </div>
      </div>
    </div>
  );
}

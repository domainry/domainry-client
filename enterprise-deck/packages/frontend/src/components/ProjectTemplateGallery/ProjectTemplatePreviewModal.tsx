import { Trans } from '@lingui/react/macro';
import { CircleCloseIcon } from '@verdent/design/icons';
import { Tooltip } from '@verdent/design';
import { Button } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useEffect, useRef } from 'react';
import type { ProjectTemplateSummary } from '../../types/projectTemplate';
import { viewportStore } from '../../utils/viewport';
import { ElectronModal, ElectronModalContent } from '../ElectronModal';
import { logTemplateItemClick, logTemplateItemDisplay } from './logTemplate';
import { ProjectTemplatePreviewMobileSheet } from './ProjectTemplatePreviewMobileSheet';
import { buildTemplatePreviewUrl } from './templatePreviewUrl';

interface Props {
  isOpen: boolean;
  template: ProjectTemplateSummary | null;
  onClose: () => void;
  onUse?: (template: ProjectTemplateSummary) => void;
}

/**
 * Preview modal for a project template. Embeds the template's live URL in
 * an `<iframe>` so the user can interact with the real site before
 * committing.
 *
 * Mobile (<768px): renders as a bottom-sheet (Figma 3425:8742) with rounded
 * top corners, an embedded preview area and Cancel / Use template buttons
 * pinned to the bottom.
 *
 * Tablet/desktop: keeps the centred modal layout with header + iframe body.
 */
export const ProjectTemplatePreviewModal = observer(
  ({ isOpen, template, onClose, onUse }: Props) => {
    const templateName = template?.title ?? '';
    const displayTitle = template?.displayTitle ?? template?.title ?? '';
    const displayDescription = template?.displayDescription ?? template?.description ?? '';

    // 127 display：modal/sheet 进入 isOpen 状态时上报；按 templateName 去重避免重复
    const reportedRef = useRef<string | null>(null);
    useEffect(() => {
      if (!isOpen || !templateName) {
        reportedRef.current = null;
        return;
      }
      if (reportedRef.current === templateName) return;
      reportedRef.current = templateName;
      logTemplateItemDisplay(templateName);
    }, [isOpen, templateName]);

    // 127 page_click：用户首次 focus 进入 iframe 视为 page_click（跨域 sandbox
    // iframe 内部事件无法监听，使用 focus 切换到 iframe 元素作为近似信号）
    const pageClickReportedRef = useRef(false);
    useEffect(() => {
      if (!isOpen || !templateName) {
        pageClickReportedRef.current = false;
        return;
      }
      const handleBlur = () => {
        if (pageClickReportedRef.current) return;
        if (document.activeElement?.tagName === 'IFRAME') {
          pageClickReportedRef.current = true;
          logTemplateItemClick('page_click', templateName);
        }
      };
      window.addEventListener('blur', handleBlur);
      return () => window.removeEventListener('blur', handleBlur);
    }, [isOpen, templateName]);

    if (!template) return null;
    const url = template.templateUrl;

    const handleClose = () => {
      logTemplateItemClick('cancel', templateName);
      onClose();
    };

    const handlePreview = () => {
      logTemplateItemClick('preview', templateName);
      if (url) {
        window.open(buildTemplatePreviewUrl(url), '_blank', 'noopener,noreferrer');
      }
    };

    const handleUse = () => {
      logTemplateItemClick('use_template', templateName);
      onUse?.(template);
    };

    if (viewportStore.isMobile) {
      return (
        <ProjectTemplatePreviewMobileSheet
          isOpen={isOpen}
          template={template}
          onClose={handleClose}
          onUse={handleUse}
        />
      );
    }

    return (
      <ElectronModal
        isOpen={isOpen}
        onOpenChange={open => {
          if (!open) handleClose();
        }}
        hideCloseButton
        size='5xl'
        classNames={{
          base: '!max-w-[min(1152px,92vw)] w-full h-[min(640px,85vh)] rounded-2xl overflow-visible',
          backdrop: 'z-[100]',
          wrapper: 'z-[100]',
        }}
      >
        <ElectronModalContent className='overflow-visible rounded-2xl'>
          {() => (
            <>
              <button
                type='button'
                onClick={handleClose}
                className='absolute bottom-[calc(100%+16px)] right-0 z-10 transition-opacity hover:opacity-80'
              >
                <CircleCloseIcon size={32} />
              </button>
              <div className='flex flex-1 flex-col gap-5 overflow-hidden rounded-2xl p-5'>
                <div className='flex items-center gap-[160px]'>
                  <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
                    <span className='truncate text-[16px] font-medium leading-6 text-black-clear-85-v2'>
                      {displayTitle}
                    </span>
                    {displayDescription && (
                      <Tooltip content={displayDescription} delay={300}>
                        <span className='truncate text-[13px] leading-5 text-black-clear-55-v2'>
                          {displayDescription}
                        </span>
                      </Tooltip>
                    )}
                  </div>
                  <div className='flex shrink-0 items-center gap-2'>
                    <Button
                      variant='secondary'
                      size='md'

                      className='rounded-[8px]' onClick={handlePreview}
                    >
                      <Trans>Preview</Trans>
                    </Button>
                    <Button
                      variant='brand'
                      size='md'

                      className='rounded-[8px] dark:text-white/85' onClick={handleUse}
                    >
                      <Trans>Use template</Trans>
                    </Button>
                  </div>
                </div>
                <div className='flex flex-1 items-center justify-center overflow-hidden rounded-lg bg-[#edeef2] dark:bg-white/[0.03]'>
                  {url ? (
                    <iframe
                      src={buildTemplatePreviewUrl(url)}
                      title={displayTitle}
                      loading='lazy'
                      sandbox='allow-scripts allow-same-origin allow-forms allow-popups'
                      className='h-full w-full border-0'
                    />
                  ) : (
                    <div className='flex h-full w-full items-center justify-center text-[13px] text-black-clear-45-v2'>
                      <Trans>No preview URL available.</Trans>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </ElectronModalContent>
      </ElectronModal>
    );
  },
);

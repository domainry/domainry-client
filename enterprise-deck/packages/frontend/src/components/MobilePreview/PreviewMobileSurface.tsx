import { useEffect } from 'react';
import type { ReactNode } from 'react';

import { PreviewMobileHeader } from './PreviewMobileHeader';

interface PreviewMobileSurfaceProps {
  title: string;
  onBack: () => void;
  children: ReactNode;
  onRefresh?: () => void;
  onOpenOverview?: () => void;
  onPublishClick?: () => void;
  headerActions?: ReactNode;
  publishSlot?: ReactNode;
  hasUrl?: boolean;
  showRefresh?: boolean;
  loadingProgress?: number | null;
  surfaceClassName?: string;
  contentClassName?: string;
}

export function PreviewMobileSurface({
  title,
  onBack,
  children,
  onRefresh,
  onOpenOverview,
  onPublishClick,
  headerActions,
  publishSlot,
  hasUrl = false,
  showRefresh = true,
  loadingProgress = null,
  surfaceClassName = 'bg-background-deck-overlay-modal-v2',
  contentClassName = 'bg-white',
}: PreviewMobileSurfaceProps) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  return (
    <div
      role='dialog'
      aria-modal='true'
      aria-label={title}
      className={`fixed inset-0 z-[var(--z-index-level-1)] flex flex-col ${surfaceClassName}`}
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <PreviewMobileHeader
        onBack={onBack}
        onRefresh={onRefresh ?? (() => undefined)}
        onOpenOverview={onOpenOverview}
        onPublish={onPublishClick}
        headerActions={headerActions}
        publishSlot={publishSlot}
        hasUrl={hasUrl}
        showRefresh={showRefresh}
      />
      {loadingProgress !== null && loadingProgress < 100 && (
        <div className='relative h-0 flex-none'>
          <div className='absolute left-0 top-0 z-10 h-0.5 w-full overflow-hidden bg-transparent'>
            <div
              className='h-full bg-button-solid-brand-v2 transition-[width] duration-300 ease-out'
              style={{ width: `${Math.max(0, Math.min(100, loadingProgress))}%` }}
            />
          </div>
        </div>
      )}
      <div className={`relative min-h-0 flex-1 ${contentClassName}`}>{children}</div>
    </div>
  );
}

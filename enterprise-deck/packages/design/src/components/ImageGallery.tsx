import React, { useCallback, useState } from 'react';
import { cn } from '../utils';
import { OverlayScroll } from './OverlayScroll';
import { SafeImg } from './SafeImg';

export interface ImageGalleryItem {
  /** Image source URL (object URL or remote). */
  url: string;
  /** Optional label displayed at the bottom-left of the main preview. */
  label?: string;
}

export interface ImageGalleryProps {
  /** List of images to display. */
  images: ImageGalleryItem[];
  /** Minimum height of the main preview area (px). Default 200. Ignored when aspectRatio is set. */
  minHeight?: number;
  /** Width / height ratio for the preview area. When set, the preview height is
   *  derived from the container width and this ratio, replacing minHeight. */
  aspectRatio?: number;
  /** Currently active (previewed) index. Controlled mode if provided. */
  activeIndex?: number;
  /** Fires when the user clicks a thumbnail to switch preview. */
  onActiveChange?: (index: number) => void;
  /** Custom renderer for the entire main preview area. */
  renderPreview?: (item: ImageGalleryItem, index: number) => React.ReactNode;
  /** Custom renderer for each thumbnail cell. When provided, replaces
   *  the default thumbnail + checkbox entirely. */
  renderThumb?: (item: ImageGalleryItem, index: number, active: boolean) => React.ReactNode;
  className?: string;
}

/**
 * Default thumbnail cell used when `renderThumb` is not provided.
 * Shows a simple image with active border indicator.
 */
function DefaultThumbCell({ url, active, onClick }: { url: string; active: boolean; onClick: () => void }) {
  return (
    <div onClick={onClick} className='relative h-14 w-14 shrink-0 cursor-pointer'>
      <div
        className={cn(
          'relative h-full w-full rounded-[12px] border-[2px] p-[2px]',
          active ? 'border-status-success-success-v2' : 'border-transparent',
        )}
      >
        <div className='h-full w-full overflow-hidden rounded-[8px]'>
          <SafeImg
            src={url}
            alt=''
            className='block h-full w-full object-cover'
            draggable={false}
            fallbackIconSize={20}
          />
        </div>
      </div>
    </div>
  );
}

export const ImageGallery: React.FC<ImageGalleryProps> = ({
  images,
  minHeight = 200,
  aspectRatio,
  activeIndex: controlledActive,
  onActiveChange,
  renderPreview,
  renderThumb,
  className,
}) => {
  // --- active index (which image is previewed) ---
  const [internalActive, setInternalActive] = useState(0);
  const activeIdx = controlledActive ?? internalActive;
  const safeActive = Math.min(activeIdx, Math.max(images.length - 1, 0));

  const handleActiveChange = useCallback(
    (i: number) => {
      if (controlledActive === undefined) setInternalActive(i);
      onActiveChange?.(i);
    },
    [controlledActive, onActiveChange],
  );

  if (images.length === 0) return null;

  const main = images[safeActive];

  // When aspectRatio is provided, use CSS aspect-ratio; otherwise fall back to minHeight.
  const previewStyle: React.CSSProperties = aspectRatio
    ? { aspectRatio: String(aspectRatio) }
    : { minHeight };

  return (
    <div className={cn('flex gap-2', className)}>
      {/* Main preview */}
      {renderPreview ? (
        <div
          className='flex min-w-0 flex-1 items-center overflow-hidden rounded-[10px]'
          style={previewStyle}
        >
          {renderPreview(main, safeActive)}
        </div>
      ) : (
        <div
          className='relative flex min-w-0 flex-1 items-center overflow-hidden rounded-[10px]'
          style={previewStyle}
        >
          <SafeImg
            src={main.url}
            alt=''
            className='block w-full rounded-[10px]'
            draggable={false}
            fallbackClassName='self-stretch rounded-[10px]'
          />
        </div>
      )}

      {/* Thumbnail column */}
      {images.length > 1 && (
        <div className='relative w-14 shrink-0 self-stretch'>
          <OverlayScroll
            className='absolute inset-y-0 left-0 right-[-8px]'
            mode='thin'
            options={{ overflow: { y: 'scroll', x: 'hidden' }, scrollbars: { autoHide: 'leave' } }}
          >
            <div className='flex flex-col items-start gap-1'>
              {images.map((img, i) =>
                renderThumb ? (
                  <div key={i} onClick={() => handleActiveChange(i)} className='cursor-pointer'>
                    {renderThumb(img, i, i === safeActive)}
                  </div>
                ) : (
                  <DefaultThumbCell
                    key={i}
                    url={img.url}
                    active={i === safeActive}
                    onClick={() => handleActiveChange(i)}
                  />
                ),
              )}
            </div>
          </OverlayScroll>
        </div>
      )}
    </div>
  );
};

ImageGallery.displayName = 'ImageGallery';

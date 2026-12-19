import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ScrollShadow } from '@verdent/design';
import { ClosureIcon } from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import { ImageOff, Play, VideoOff } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { isVideoAttachmentType } from '@/constants/dndPolicy';
import { menuService } from '../../../services/MenuService';
import { AnimatePresence, Motion } from '../../Motion';
import { createThumbnailBlob } from './createThumbnail';
import { AttachedImage, ImageAttachmentController } from './ImageAttachmentController';
import { ImagePreviewModal } from './ImagePreviewModal';

function buildFallbackImageUrl(
  urlPath: string | undefined,
  canUseLocalPathPreview: boolean,
): string | undefined {
  if (!urlPath) return undefined;
  if (urlPath.startsWith('blob:') || urlPath.startsWith('data:image/')) return urlPath;
  if (urlPath.startsWith('data:')) return urlPath;

  if (!canUseLocalPathPreview) return undefined;
  // Windows absolute path (e.g. C:\Users\... or C:/Users/...): convert
  // backslashes to forward slashes so the WHATWG URL parser does not leave
  // them percent-encoded in pathname, which makes `path.resolve` in the main
  // process produce a corrupt path and fail the allow-list check (403).
  if (/^[a-zA-Z]:[/\\]/.test(urlPath)) {
    const unixPath = urlPath.replace(/\\/g, '/');
    return `verdent-preview:///${unixPath}`;
  }
  const normalized = urlPath.startsWith('/') ? urlPath : `/${urlPath}`;
  return `verdent-preview://${normalized}`;
}

interface ImageAttachmentViewProps {
  readonly?: boolean;
  controller: ImageAttachmentController;
  className?: string;
}

type ImageWithDisplayUrl = AttachedImage & {
  displayUrl?: string;
  thumbUrl?: string;
};

// Per-id object URL cache. Avoids revoking + recreating every <img> source
// whenever a single image is added/removed, which previously forced the
// browser to re-decode every other (large) image on the main thread.
type UrlCacheEntry = {
  fileRef?: File;
  fullUrl?: string;
  thumbUrl?: string;
};

export const ImageAttachmentView: React.FC<ImageAttachmentViewProps> = observer(
  ({ controller, readonly = false, className }) => {
    const images = controller.attachedImages;
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedImageId, setSelectedImageId] = useState<string>();
    const [imagesWithUrls, setImagesWithUrls] = useState<Array<ImageWithDisplayUrl>>([]);
    const [imageUrlLoading, setImageUrlLoading] = useState(images.length > 0);
    const urlCacheRef = useRef<Map<string, UrlCacheEntry>>(new Map());
    const hasPendingObjectUrl = images.some(img => {
      if (!img.file) return false;
      const cached = urlCacheRef.current.get(img.id);
      return cached?.fileRef !== img.file || !cached.fullUrl;
    });
    const loading = controller.loading || imageUrlLoading || hasPendingObjectUrl;

    // Sync URL cache with the current image list:
    //   - revoke entries whose id disappeared,
    //   - revoke + recreate entries whose underlying File changed,
    //   - create new objectURL only for newly-added file-backed images,
    //   - generate (lazy, async) a small thumbnail per file off the main
    //     thread so the 44x44 list does not decode multi-MB originals.
    useEffect(() => {
      const cache = urlCacheRef.current;
      const nextIds = new Set(images.map(i => i.id));

      // 1. Drop entries that no longer exist.
      for (const [id, entry] of cache) {
        if (!nextIds.has(id)) {
          if (entry.fullUrl) URL.revokeObjectURL(entry.fullUrl);
          if (entry.thumbUrl) URL.revokeObjectURL(entry.thumbUrl);
          cache.delete(id);
        }
      }

      // 2. Ensure every current file-backed image has a full objectURL.
      const newlyFiledIds: string[] = [];
      for (const img of images) {
        if (!img.file) {
          // Drop any stale file-backed cache for this id.
          const existing = cache.get(img.id);
          if (existing) {
            if (existing.fullUrl) URL.revokeObjectURL(existing.fullUrl);
            if (existing.thumbUrl) URL.revokeObjectURL(existing.thumbUrl);
            cache.delete(img.id);
          }
          continue;
        }
        const existing = cache.get(img.id);
        if (existing && existing.fileRef === img.file && existing.fullUrl) {
          continue;
        }
        // File reference changed (e.g. background compression replaced the
        // original). Recreate the full-resolution URL but KEEP the existing
        // thumbnail so the user does not see a flicker -- the thumbnail was
        // generated from the same visual content and is still accurate.
        if (existing?.fullUrl) URL.revokeObjectURL(existing.fullUrl);
        cache.set(img.id, {
          fileRef: img.file,
          fullUrl: URL.createObjectURL(img.file),
          thumbUrl: existing?.thumbUrl,
        });
        // Only schedule thumbnail generation when we don't already have one.
        if (!existing?.thumbUrl) newlyFiledIds.push(img.id);
      }

      const project = (): ImageWithDisplayUrl[] =>
        images.map(img => {
          const entry = cache.get(img.id);
          // Desktop `verdent-preview://` can race/fail on first paint and
          // cannot read SSH remote paths, so desktop waits for a restored blob.
          // Web mode keeps its HTTP preview fallback.
          const fallbackUrl = buildFallbackImageUrl(
            img.urlPath,
            controller.canUseLocalPathPreview,
          );
          return {
            ...img,
            displayUrl: entry?.fullUrl ?? fallbackUrl,
            thumbUrl: entry?.thumbUrl,
          };
        });

      setImagesWithUrls(project());
      setImageUrlLoading(false);

      // 3. Generate thumbnails for newly added file-backed images.
      let cancelled = false;
      if (newlyFiledIds.length > 0) {
        (async () => {
          for (const id of newlyFiledIds) {
            const entry = cache.get(id);
            if (!entry?.fileRef) continue;
            const blob = await createThumbnailBlob(entry.fileRef);
            if (cancelled) return;
            // The image may have been removed while the thumbnail was being
            // generated; bail out if its cache entry is gone or replaced.
            const current = cache.get(id);
            if (!current || current.fileRef !== entry.fileRef) continue;
            if (!blob) continue;
            current.thumbUrl = URL.createObjectURL(blob);
          }
          if (!cancelled) setImagesWithUrls(project());
        })();
      }

      return () => {
        cancelled = true;
      };
    }, [images]);

    // Final cleanup on unmount.
    useEffect(() => {
      const cache = urlCacheRef.current;
      return () => {
        for (const entry of cache.values()) {
          if (entry.fullUrl) URL.revokeObjectURL(entry.fullUrl);
          if (entry.thumbUrl) URL.revokeObjectURL(entry.thumbUrl);
        }
        cache.clear();
      };
    }, []);

    const handleImageClick = (imageId: string) => {
      setSelectedImageId(imageId);
      setIsModalOpen(true);
    };

    const validImages = imagesWithUrls
      .filter(img => img.displayUrl)
      .map(img => ({
        id: img.id,
        name: img.name,
        objectUrl: img.displayUrl!,
        file: img.file,
        type: img.type,
      }));

    return (
      <>
        <AnimatePresence mode='wait' initial={false}>
          {images.length > 0 && (
            <Motion
              key='image-attachment-container'
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.1, ease: 'easeInOut' }}
            >
              <ScrollShadow
                orientation='horizontal'
                hideScrollBar
                className={`flex gap-2 overflow-y-hidden overflow-x-auto ${className ?? ''}`}
              >
                <AnimatePresence mode='popLayout' initial={false}>
                  {imagesWithUrls.map(image => (
                    <Motion
                      key={image.id}
                      className={`group/attachment-image relative flex flex-none select-none items-center justify-center overflow-visible border bg-background-feed-AI-background-v2 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-black-clear-25-v2 ${
                        readonly
                          ? 'h-[64px] w-[64px] rounded-[8px] border-border-clear-6-4-v2'
                          : 'h-[68px] w-[68px] cursor-pointer rounded-[10px] border-border-clear-10-6-v2'
                      }`}
                      role={image.displayUrl ? 'button' : undefined}
                      tabIndex={image.displayUrl ? 0 : undefined}
                      aria-label={image.displayUrl ? image.name : undefined}
                      onKeyDown={event => {
                        if (
                          image.displayUrl &&
                          (event.key === 'Enter' || event.key === ' ')
                        ) {
                          event.preventDefault();
                          handleImageClick(image.id);
                        }
                      }}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0, scale: 0.8 }}
                      transition={{ duration: 0.15, ease: 'easeInOut' }}
                      layout
                    >
                      {!image.displayUrl &&
                        (loading ? null : <ImageOff className='h-6 w-6 text-default-500' />)}
                      {image.displayUrl && (
                        <div
                          className={`absolute inset-0 overflow-hidden ${
                            readonly ? 'rounded-[7px]' : 'rounded-[9px]'
                          }`}
                        >
                          <ImageThumbnail
                            image={image}
                            controller={controller}
                            size={readonly ? 64 : 68}
                            onClick={handleImageClick}
                            onDelete={
                              readonly ? undefined : () => controller.removeImage(image.id)
                            }
                          />
                        </div>
                      )}
                      {!readonly && (
                        <IconButton
                          icon={<ClosureIcon size={10} />}
                          size={20}
                          onPointerDown={event => {
                            event.preventDefault();
                            event.stopPropagation();
                          }}
                          onClick={event => {
                            event.preventDefault();
                            event.stopPropagation();
                            controller.removeImage(image.id);
                          }}
                          className='absolute top-1 right-1 z-10 !size-4 !min-w-4 rounded-full !bg-black-clear-85-v2 !text-white-clear-100-v2 shadow-sm data-[hover=true]:!bg-black-clear-100-v2'
                          aria-label={`${t`Remove`} ${image.name}`}
                        />
                      )}
                    </Motion>
                  ))}
                </AnimatePresence>
              </ScrollShadow>
            </Motion>
          )}
        </AnimatePresence>
        <ImagePreviewModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          images={validImages}
          initialImageId={selectedImageId}
          onDelete={readonly ? undefined : id => controller.removeImage(id)}
        />
      </>
    );
  },
);

const ImageThumbnail: React.FC<{
  image: ImageWithDisplayUrl;
  controller: ImageAttachmentController;
  size: number;
  onClick: (imageId: string) => void;
  onDelete?: () => void;
}> = observer(({ image, controller, size, onClick, onDelete }) => {
  useLingui();
  const [failedSrc, setFailedSrc] = useState<string>();

  const handleContextMenu = useCallback(
    async (e: React.MouseEvent) => {
      e.preventDefault();
      if (!image.file) return;

      const file = image.file;
      const items = [
        // Clipboard writes only accept image MIME types, so video attachments
        // expose deletion only.
        ...(isVideoAttachmentType(file.type)
          ? []
          : [
              {
                label: t`Copy`,
                command: 'copy-image',
                onClick: async () => {
                  const blob = new Blob([await file.arrayBuffer()], { type: file.type });
                  await navigator.clipboard.write([new ClipboardItem({ [file.type]: blob })]);
                },
              },
            ]),
        ...(onDelete
          ? [
              {
                label: t`Delete`,
                command: 'delete-image',
                onClick: onDelete,
              },
            ]
          : []),
      ];
      if (items.length === 0) return;
      await menuService.showMenu(`image-attachment-${image.id}`, items);
    },
    [image.id, image.file, onDelete],
  );

  // Prefer the lightweight thumbnail when it is ready; fall back to the full
  // image so first paint is not delayed while the bitmap is being generated.
  const src = image.thumbUrl ?? image.displayUrl;
  const isVideo = isVideoAttachmentType(image.type);
  const isCompressing = controller.isCompressing(image.id);
  const compressionProgress = controller.getCompressionProgress(image.id) ?? 0;
  const isUploading = controller.isUploading(image.id);
  const uploadProgress = controller.getUploadProgress(image.id) ?? 0;
  // Compression and upload happen in series; only one overlay is ever active
  // at a time. Pick the active phase for the progress ring.
  const showSpinner = isCompressing || isUploading;
  const spinnerProgress = isCompressing ? compressionProgress : uploadProgress;
  const mediaClassName =
    'h-full w-full cursor-pointer object-cover object-center transition-opacity duration-150 group-hover/attachment-image:opacity-90';

  if (!src) return null;
  if (failedSrc === src) {
    return isVideo ? (
      <VideoOff className='h-6 w-6 text-default-500' />
    ) : (
      <ImageOff className='h-6 w-6 text-default-500' />
    );
  }
  return (
    <>
      {isVideo ? (
        // `preload='metadata'` paints the first frame as the poster without
        // downloading/decoding the whole clip.
        <video
          src={src}
          aria-label={image.name}
          muted
          playsInline
          preload='metadata'
          onError={() => setFailedSrc(src)}
          onContextMenu={handleContextMenu}
          className={mediaClassName}
          onClick={() => onClick(image.id)}
        />
      ) : (
        <img
          src={src}
          alt={image.name}
          width={size}
          height={size}
          loading='lazy'
          decoding='async'
          onError={() => setFailedSrc(src)}
          onContextMenu={handleContextMenu}
          className={mediaClassName}
          onClick={() => onClick(image.id)}
        />
      )}
      {isVideo && !showSpinner && (
        <div className='pointer-events-none absolute inset-0 flex items-center justify-center'>
          <span className='flex size-5 items-center justify-center rounded-full bg-black-clear-45-v2'>
            <Play size={10} className='text-white-clear-100-v2' fill='currentColor' />
          </span>
        </div>
      )}
      {showSpinner && (
        <div
          className='pointer-events-none absolute inset-0 flex items-center justify-center bg-black-clear-45-v2'
          role='progressbar'
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(100, spinnerProgress)}
        >
          <CompressLoadingSpinner progress={spinnerProgress} size={24} />
        </div>
      )}
    </>
  );
});

// Determinate progress ring matching the Figma "其它/loading" asset:
// a faint full ring (white 35%) overlaid by a brighter arc (white 85%)
// that grows from 0% to 100% as compression progresses.
const CompressLoadingSpinner: React.FC<{ size?: number; progress: number }> = ({
  size = 16,
  progress,
}) => {
  // Stroke ring rendered on a 16x16 viewBox; r=6, stroke=2 keeps the visual
  // weight identical to the Figma reference (which uses two filled paths to
  // simulate a 2px ring within a 16px square).
  const radius = 6;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, progress));
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <svg
      width={size}
      height={size}
      viewBox='0 0 16 16'
      fill='none'
      xmlns='http://www.w3.org/2000/svg'
      aria-hidden
    >
      <circle cx='8' cy='8' r={radius} stroke='white' strokeOpacity='0.35' strokeWidth='2.5' />
      <circle
        cx='8'
        cy='8'
        r={radius}
        stroke='white'
        strokeOpacity='0.85'
        strokeWidth='2.5'
        strokeLinecap='butt'
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        transform='rotate(-90 8 8)'
        style={{ transition: 'stroke-dashoffset 150ms linear' }}
      />
    </svg>
  );
};

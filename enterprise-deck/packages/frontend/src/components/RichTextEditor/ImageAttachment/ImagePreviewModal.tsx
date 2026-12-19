import { t } from '@lingui/core/macro';
import { Modal, ModalContent } from '@verdent/design';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';

import { isVideoAttachmentType } from '@/constants/dndPolicy';
import { copyImage, saveImage } from '@/hooks/imageActions';
import type { ImageSource } from '@/hooks/useImageUrl';
import { contextMenuService } from '@/services/contextMenuService';
import { AnimatePresence } from '../../Motion';

interface ImageData {
  id: string;
  name: string;
  objectUrl: string;
  file?: File;
  /** MIME type. `video/*` switches the preview to a playable <video>. */
  type?: string;
  /** Original image source (file path / base64). When provided, enables
   *  accurate Copy and Save operations via IPC. */
  source?: ImageSource;
}

interface ImagePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  images: ImageData[];
  initialImageId?: string;
  onDelete?: (imageId: string) => void;
}

function resolveActionSource(image: ImageData): ImageSource | undefined {
  if (!image.source) return undefined;
  if (/^https?:\/\//i.test(image.objectUrl) && !image.source.url) {
    return { ...image.source, url: image.objectUrl };
  }
  return image.source;
}

export const ImagePreviewModal: React.FC<ImagePreviewModalProps> = ({
  isOpen,
  onClose,
  images,
  initialImageId,
  onDelete,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [imageScale, setImageScale] = useState(1);
  const dragStartRef = useRef<{ imageX: number; imageY: number; pointerX: number; pointerY: number } | null>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [imagePosition, setImagePosition] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialImageId && images.length > 0) {
      const index = images.findIndex(img => img.id === initialImageId);
      setCurrentIndex(index >= 0 ? index : 0);
      setImageScale(1);
      setImagePosition({ x: 0, y: 0 });
    }
  }, [initialImageId, images]);

  // 监听 images 变化，确保 currentIndex 始终有效
  useEffect(() => {
    if (images.length === 0) {
      // 如果所有图片都被删除了，关闭 Modal
      onClose();
      return;
    }

    // 如果当前索引超出范围，调整到有效范围内
    if (currentIndex >= images.length) {
      setCurrentIndex(images.length - 1);
    }
  }, [images.length, currentIndex, onClose]); // 只监听 images.length 避免过度渲染

  const clampImagePosition = useCallback(
    (position: { x: number; y: number }, scale = imageScale) => {
      const imageElement = imageRef.current;
      if (!imageElement || scale <= 1) return { x: 0, y: 0 };

      const maxX = (imageElement.clientWidth * (scale - 1)) / 2;
      const maxY = (imageElement.clientHeight * (scale - 1)) / 2;

      return {
        x: Math.max(-maxX, Math.min(maxX, position.x)),
        y: Math.max(-maxY, Math.min(maxY, position.y)),
      };
    },
    [imageScale],
  );

  const handlePrevious = () => {
    contextMenuService.select(null);
    setImageScale(1);
    setImagePosition({ x: 0, y: 0 });
    setCurrentIndex(prev => (prev > 0 ? prev - 1 : images.length - 1));
  };

  const handleNext = () => {
    contextMenuService.select(null);
    setImageScale(1);
    setImagePosition({ x: 0, y: 0 });
    setCurrentIndex(prev => (prev < images.length - 1 ? prev + 1 : 0));
  };

  const handleZoomOut = () => {
    setImageScale(prev => {
      const nextScale = Math.max(0.5, prev - 0.25);
      setImagePosition(position => clampImagePosition(position, nextScale));
      return nextScale;
    });
  };

  const handleZoomIn = () => {
    setImageScale(prev => Math.min(3, prev + 0.25));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLImageElement>) => {
    if (imageScale <= 1) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      imageX: imagePosition.x,
      imageY: imagePosition.y,
      pointerX: e.clientX,
      pointerY: e.clientY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!dragStartRef.current) return;
    const deltaX = e.clientX - dragStartRef.current.pointerX;
    const deltaY = e.clientY - dragStartRef.current.pointerY;
    setImagePosition(
      clampImagePosition({
        x: dragStartRef.current.imageX + deltaX,
        y: dragStartRef.current.imageY + deltaY,
      }),
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') handlePrevious();
    if (e.key === 'ArrowRight') handleNext();
    if (e.key === 'Escape') onClose();
  };

  const handleContextMenu = useCallback(
    async (e: React.MouseEvent) => {
      e.preventDefault();
      const safeIndex = Math.max(0, Math.min(currentIndex, images.length - 1));
      const image = images[safeIndex];
      if (!image) return;
      const actionSource = resolveActionSource(image);

      const action = await contextMenuService.open({
        items: [
          // Copy/Save go through the image clipboard + IPC helpers, which only
          // handle image MIME types; video keeps the built-in player controls
          // for downloading.
          ...(isVideoAttachmentType(image.type)
            ? []
            : [
                { action: 'copy-image', label: t`Copy` },
                { action: 'save-image', label: t`Save as` },
              ]),
          ...(onDelete ? [{ action: 'delete-image', label: t`Delete`, danger: true }] : []),
        ],
        x: e.clientX,
        y: e.clientY,
        container: containerRef.current ?? undefined,
      });

      if (action === 'copy-image') {
        if (image.file) {
          const blob = new Blob([await image.file.arrayBuffer()], { type: image.file.type });
          await navigator.clipboard.write([new ClipboardItem({ [image.file.type]: blob })]);
        } else if (actionSource) {
          await copyImage(actionSource);
        } else {
          const resp = await fetch(image.objectUrl);
          const blob = await resp.blob();
          const mimeType = blob.type || 'image/png';
          await navigator.clipboard.write([new ClipboardItem({ [mimeType]: blob })]);
        }
      } else if (action === 'save-image') {
        if (actionSource) {
          await saveImage(actionSource, image.name);
        } else if (image.file) {
          const source: ImageSource = { path: image.objectUrl, mediaType: image.file.type };
          await saveImage(source, image.name);
        } else {
          const a = document.createElement('a');
          a.href = image.objectUrl;
          a.download = image.name || 'image.png';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        }
      } else if (action === 'delete-image') {
        onDelete?.(image.id);
      }
    },
    [currentIndex, images, onDelete],
  );

  if (images.length === 0) return null;

  // 确保 currentIndex 在有效范围内
  const safeCurrentIndex = Math.max(0, Math.min(currentIndex, images.length - 1));
  const currentImage = images[safeCurrentIndex];

  // 如果当前图片不存在，返回 null（这种情况理论上不应该发生，但增加防护）
  if (!currentImage) return null;

  const isVideo = isVideoAttachmentType(currentImage.type);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size='full'
      hideCloseButton
      classNames={{
        backdrop: 'bg-black/80',
        base: 'bg-transparent shadow-none border-none outline-none m-0 p-0',
        body: 'p-0',
        header: 'hidden',
        footer: 'hidden',
        closeButton: 'hidden',
      }}
    >
      <ModalContent className='bg-transparent shadow-none border-none outline-none m-0 p-0 h-full w-full'>
        <div
          ref={containerRef}
          className='h-screen w-screen flex flex-col items-center justify-center relative outline-none'
          onKeyDown={handleKeyDown}
          tabIndex={-1}
        >
          {/* Image container */}
          <div
            className='flex-1 w-full flex items-center justify-center p-8 outline-none'
            onClick={e => {
              if (e.target === e.currentTarget) onClose();
            }}
          >
            <AnimatePresence mode='wait'>
              {isVideo ? (
                // biome-ignore lint/a11y/useMediaCaption: User-attached videos do not include caption tracks.
                <motion.video
                  key={currentImage.id}
                  src={currentImage.objectUrl}
                  aria-label={currentImage.name}
                  controls
                  autoPlay
                  playsInline
                  className='max-h-[80vh] max-w-[80vw] object-contain'
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.15 }}
                  onContextMenu={handleContextMenu}
                />
              ) : (
                <motion.img
                  ref={imageRef}
                  key={currentImage.id}
                  src={currentImage.objectUrl}
                  alt={currentImage.name}
                  className={`max-w-[80vw] max-h-[80vh] object-contain ${imageScale > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{
                    opacity: 1,
                    scale: imageScale,
                    x: imagePosition.x,
                    y: imagePosition.y,
                  }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.15 }}
                  onContextMenu={handleContextMenu}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                />
              )}
            </AnimatePresence>
          </div>

          {/* Toolbar */}
          <div className='absolute bottom-8 left-1/2 transform -translate-x-1/2 bg-black/70 backdrop-blur-sm rounded-lg px-4 py-2 flex items-center gap-2'>
            {/* Previous button */}
            {images.length > 1 && (
              <button
                onClick={handlePrevious}
                className='p-2 text-white hover:bg-white/20 rounded-md transition-colors'
                aria-label={t`Previous image`}
              >
                <ChevronLeft className='w-5 h-5' />
              </button>
            )}

            {/* Image counter */}
            <span className='text-white text-sm px-2'>
              {safeCurrentIndex + 1} / {images.length}
            </span>

            {/* Next button */}
            {images.length > 1 && (
              <button
                onClick={handleNext}
                className='p-2 text-white hover:bg-white/20 rounded-md transition-colors'
                aria-label={t`Next image`}
              >
                <ChevronRight className='w-5 h-5' />
              </button>
            )}

            {/* Zoom controls apply to images only */}
            {!isVideo && (
              <>
                {/* Zoom out button */}
                <button
                  onClick={handleZoomOut}
                  disabled={imageScale <= 0.5}
                  className='p-2 text-white hover:bg-white/20 rounded-md transition-colors disabled:opacity-40 disabled:hover:bg-transparent'
                  aria-label={t`Zoom out`}
                >
                  <ZoomOut className='w-5 h-5' />
                </button>

                {/* Zoom in button */}
                <button
                  onClick={handleZoomIn}
                  disabled={imageScale >= 3}
                  className='p-2 text-white hover:bg-white/20 rounded-md transition-colors disabled:opacity-40 disabled:hover:bg-transparent'
                  aria-label={t`Zoom in`}
                >
                  <ZoomIn className='w-5 h-5' />
                </button>
              </>
            )}

            {/* Divider */}
            <div className='w-px h-6 bg-white/30 mx-1' />

            {/* Close button */}
            <button
              onClick={onClose}
              className='p-2 text-white hover:bg-white/20 rounded-md transition-colors'
              aria-label={t`Close`}
            >
              <X className='w-5 h-5' />
            </button>
          </div>

          {/* Navigation overlay for large screens */}
          {images.length > 1 && (
            <>
              <button
                onClick={handlePrevious}
                className='absolute left-4 top-1/2 transform -translate-y-1/2 p-3 text-white hover:bg-white/20 rounded-full transition-colors opacity-70 hover:opacity-100'
                aria-label={t`Previous image`}
              >
                <ChevronLeft className='w-8 h-8' />
              </button>
              <button
                onClick={handleNext}
                className='absolute right-4 top-1/2 transform -translate-y-1/2 p-3 text-white hover:bg-white/20 rounded-full transition-colors opacity-70 hover:opacity-100'
                aria-label={t`Next image`}
              >
                <ChevronRight className='w-8 h-8' />
              </button>
            </>
          )}
        </div>
      </ModalContent>
    </Modal>
  );
};

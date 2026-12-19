import { Modal, ModalContent } from '@heroui/react';
import React, { useEffect, useState } from 'react';
import { DownloadPlanWindowIcon } from '../icons/DownloadPlanWindowIcon';
import { cn } from '../utils';
import { AuroraLoader } from './AuroraLoader';
import { IconButton } from './IconButtonV2';

export interface SafeVideoProps extends React.VideoHTMLAttributes<HTMLVideoElement> {
  /** Override the default fallback content shown when video loading fails. */
  fallback?: React.ReactNode;
  /** Extra classes appended to the loading and fallback wrappers. */
  fallbackClassName?: string;
  /**
   * Loading-state animation:
   * - `'pulse'` (default): breathing gray placeholder block.
   * - `'aurora'`: animated WebGL aurora background.
   */
  loadingVariant?: 'pulse' | 'aurora';
  /** File name used by the built-in hover download action. Omit to hide the action. */
  downloadFileName?: string;
  /** Accessible label and tooltip for the built-in download action. */
  downloadLabel?: string;
}

type DivPassThroughKeys = 'style' | 'title' | 'id';

const logVideoError = (video: HTMLVideoElement, src: SafeVideoProps['src']) => {
  console.error('[SafeVideo] Failed to load video', {
    src,
    currentSrc: video.currentSrc,
    mediaErrorCode: video.error?.code,
    mediaErrorMessage: video.error?.message,
    networkState: video.networkState,
    readyState: video.readyState,
    error: video.error,
  });
};

/**
 * Video wrapper that treats an empty `src` as loading and replaces a failed
 * video with a neutral fallback instead of leaving the browser error UI.
 */
export const SafeVideo = React.forwardRef<HTMLVideoElement, SafeVideoProps>((props, ref) => {
  const {
    src,
    className,
    fallback,
    fallbackClassName,
    loadingVariant = 'pulse',
    downloadFileName,
    downloadLabel = 'Download',
    onClick,
    onError,
    ...rest
  } = props;
  const [errored, setErrored] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    setErrored(false);
    setPreviewOpen(false);
  }, [src]);

  const passThrough: Pick<React.VideoHTMLAttributes<HTMLVideoElement>, DivPassThroughKeys> = {
    style: rest.style,
    title: rest.title,
    id: rest.id,
  };

  if (errored) {
    if (fallback !== undefined) return <>{fallback}</>;
    return (
      <div
        {...passThrough}
        role='img'
        aria-label={rest['aria-label']}
        className={cn(
          className,
          'flex items-center justify-center bg-black-clear-6-v2 text-black-clear-25-v2',
          fallbackClassName,
        )}
      >
        <span
          aria-hidden='true'
          className='ml-1 h-0 w-0 border-y-[10px] border-l-[16px] border-y-transparent border-l-current'
        />
      </div>
    );
  }

  if (!src) {
    if (loadingVariant === 'aurora') {
      return (
        <div
          {...passThrough}
          className={cn(
            className,
            'relative overflow-hidden bg-black-clear-6-v2',
            fallbackClassName,
          )}
        >
          <AuroraLoader className='absolute inset-0 h-full w-full' />
        </div>
      );
    }

    return (
      <div
        {...passThrough}
        className={cn(className, 'animate-pulse bg-black-clear-6-v2', fallbackClassName)}
      />
    );
  }

  return (
    <>
      <video
        ref={ref}
        {...rest}
        src={src}
        className={cn(className, 'cursor-pointer')}
        autoPlay
        loop
        muted
        controls={false}
        onClick={event => {
          onClick?.(event);
          if (!event.defaultPrevented) setPreviewOpen(true);
        }}
        onError={event => {
          logVideoError(event.currentTarget, src);
          setErrored(true);
          onError?.(event);
        }}
      />
      {downloadFileName && (
        <span className='pointer-events-none absolute right-3 top-3 z-10 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100'>
          <IconButton
            size={20}
            tooltip={downloadLabel}
            icon={<DownloadPlanWindowIcon size={12} />}
            className='rounded-[4px] bg-black/15 text-white ring-1 ring-white/15 backdrop-blur-[2px] data-[hover=true]:bg-black/25 data-[hover=true]:ring-white/25'
            onPress={() => {
              const anchor = document.createElement('a');
              anchor.href = src;
              anchor.download = downloadFileName;
              anchor.rel = 'noopener';
              anchor.click();
            }}
          />
        </span>
      )}
      <Modal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        size='full'
        classNames={{
          backdrop: 'bg-black/80',
          base: 'm-0 border-none bg-transparent p-0 shadow-none',
          closeButton: 'right-5 top-5 z-20 text-white hover:bg-white/20',
        }}
      >
        <ModalContent className='h-full w-full border-none bg-transparent p-0 shadow-none'>
          <style>{`
            .verdent-video-preview-player::-webkit-media-controls-fullscreen-button,
            .verdent-video-preview-player::-webkit-media-controls-overflow-button {
              display: none !important;
            }
          `}</style>
          <div className='flex h-screen w-screen items-center justify-center p-8'>
            {/* biome-ignore lint/a11y/useMediaCaption: Generated videos do not include caption tracks. */}
            <video
              src={src}
              controls
              autoPlay
              playsInline
              disablePictureInPicture
              disableRemotePlayback
              controlsList='nodownload nofullscreen noplaybackrate noremoteplayback'
              className='verdent-video-preview-player max-h-[85vh] max-w-[90vw] bg-black object-contain'
              onError={event => logVideoError(event.currentTarget, src)}
            />
          </div>
        </ModalContent>
      </Modal>
    </>
  );
});

SafeVideo.displayName = 'SafeVideo';

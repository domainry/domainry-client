import {
  PptxViewer,
  RECOMMENDED_ZIP_LIMITS,
  type PptxViewer as PptxViewerInstance,
} from '@aiden0z/pptx-renderer';
import { useEffect, useRef } from 'react';

export interface PptxPreviewProps {
  data: ArrayBuffer;
  initialSlide?: number;
  renderMode?: 'list' | 'slide';
  className?: string;
  onReady?(): void;
  onError?(error: Error): void;
}

export function PptxPreview({
  data,
  initialSlide,
  renderMode = 'list',
  className,
  onReady,
  onError,
}: PptxPreviewProps): React.ReactElement {
  const containerRef = useRef<HTMLDivElement>(null);
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);

  onReadyRef.current = onReady;
  onErrorRef.current = onError;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const abortController = new AbortController();
    let viewer: PptxViewerInstance | null = null;

    void PptxViewer.open(data, container, {
      zipLimits: RECOMMENDED_ZIP_LIMITS,
      lazySlides: true,
      lazyMedia: true,
      pdfjs: false,
      renderMode,
      signal: abortController.signal,
      listOptions: {
        windowed: true,
        initialSlides: 4,
        batchSize: 8,
        overscanViewport: 1.5,
      },
    })
      .then(createdViewer => {
        if (abortController.signal.aborted) {
          createdViewer.destroy();
          return;
        }
        viewer = createdViewer;
        const slideIndex = (initialSlide ?? 1) - 1;
        if (!Number.isSafeInteger(slideIndex) || slideIndex < 0 || slideIndex >= createdViewer.slideCount) {
          throw new Error('The requested slide is outside the presentation.');
        }
        return createdViewer.goToSlide(slideIndex, { behavior: 'instant', block: 'center' })
          .then(() => onReadyRef.current?.());
      })
      .catch(error => {
        if (abortController.signal.aborted) return;
        onErrorRef.current?.(error instanceof Error ? error : new Error(String(error)));
      });

    return () => {
      abortController.abort();
      viewer?.destroy();
      container.replaceChildren();
    };
  }, [data, initialSlide, renderMode]);

  return <div ref={containerRef} className={className} />;
}

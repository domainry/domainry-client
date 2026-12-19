import { t } from '@lingui/core/macro';
import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist';
import pdfWorkerURL from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useEffect, useRef, useState } from 'react';

GlobalWorkerOptions.workerSrc = pdfWorkerURL;

export function KnowledgeCitationPdfPreview({ buffer, page = 1, onReady, onFailure }: {
  buffer: ArrayBuffer; page?: number; onReady(): void; onFailure(): void;
}) {
  const [document, setDocument] = useState<PDFDocumentProxy>();
  const [width, setWidth] = useState(0);
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRefs = useRef(new Map<number, HTMLCanvasElement>());
  const pageRefs = useRef(new Map<number, HTMLDivElement>());
  useEffect(() => {
    let active = true;
    const task = getDocument({ data: buffer.slice(0) });
    void task.promise.then(pdf => {
      if (!active) return;
      if (!Number.isSafeInteger(page) || page < 1 || page > pdf.numPages) throw new Error('Original PDF page is outside the document');
      setDocument(pdf);
    }).catch(() => { if (active) onFailure(); });
    return () => { active = false; void task.destroy(); };
  }, [buffer, page, onFailure]);
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(() => setWidth(viewport.clientWidth));
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!document || !width) return;
    let active = true;
    const renders: RenderTask[] = [];
    const renderPages = async () => {
      for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
        if (!active) return;
        const canvas = canvasRefs.current.get(pageNumber);
        if (!canvas) continue;
        const pdfPage = await document.getPage(pageNumber);
        if (!active) return;
        const unscaled = pdfPage.getViewport({ scale: 1 });
        const scale = Math.max(0.1, (width - 32) / unscaled.width);
        const viewport = pdfPage.getViewport({ scale });
        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.ceil(viewport.width * ratio);
        canvas.height = Math.ceil(viewport.height * ratio);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        const render = pdfPage.render({
          canvas,
          viewport,
          transform: [ratio, 0, 0, ratio, 0, 0],
        });
        renders.push(render);
        await render.promise;
        if (pageNumber === page && active) {
          pageRefs.current.get(pageNumber)?.scrollIntoView({ block: 'start' });
          onReady();
        }
      }
    };
    void renderPages().catch(() => { if (active) onFailure(); });
    return () => {
      active = false;
      for (const render of renders) render.cancel();
    };
  }, [document, page, width, onReady, onFailure]);
  return (
    <div ref={viewportRef} className='size-full overflow-auto bg-neutral-100 px-4 py-3 text-black'>
      <div className='mx-auto flex w-full flex-col gap-4'>
        {Array.from({ length: document?.numPages ?? 0 }, (_, index) => {
          const pageNumber = index + 1;
          return (
            <div
              key={pageNumber}
              ref={element => {
                if (element) pageRefs.current.set(pageNumber, element);
                else pageRefs.current.delete(pageNumber);
              }}
              className='relative flex w-full justify-center bg-white shadow-sm'
            >
              <canvas
                ref={element => {
                  if (element) canvasRefs.current.set(pageNumber, element);
                  else canvasRefs.current.delete(pageNumber);
                }}
                aria-label={t`Page ${pageNumber}`}
                className='block max-w-full'
              />
              <span className='absolute right-2 bottom-1 rounded bg-white/80 px-1.5 py-0.5 text-[10px] text-neutral-500'>
                {pageNumber} / {document?.numPages}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { PptxPreview } from '@verdent/app-shared-ui/presentation';
import type { KnowledgeCitationContext } from '@verdent/core/services/Application/KnowledgeAgentToolPort';
import { Spinner } from '@verdent/design';
import { BROWSER_SESSION_PARTITION } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { enterpriseIdentityModel } from '../models/EnterpriseIdentityModel';
import { ipcService } from '../services/IPCService';
import { KnowledgeCitationSpreadsheetPreview, KnowledgeCitationWordPreview } from './KnowledgeCitationOfficePreview';
import { KnowledgeCitationPdfPreview } from './KnowledgeCitationPdfPreview';

type OriginalPreview = Awaited<ReturnType<typeof ipcService.enterpriseKnowledge.previewOriginalCitation>>;
const pendingOriginalPreviews = new WeakMap<object, Map<string, Promise<OriginalPreview>>>();

function resolveOriginalPreview(scope: object, href: string, context?: KnowledgeCitationContext): Promise<OriginalPreview> {
  const key = JSON.stringify([href, context]);
  const pending = pendingOriginalPreviews.get(scope) ?? new Map<string, Promise<OriginalPreview>>();
  pendingOriginalPreviews.set(scope, pending);
  const existing = pending.get(key);
  if (existing) return existing;
  // Typed source anchors and authorized text are retained for Office
  // positioning; this IPC never invokes generated page-image previews.
  const request = ipcService.enterpriseKnowledge.previewOriginalCitation(href, context)
    .finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

export function positionFilezOriginalPreview(openURL: string, page?: number): string {
  const url = new URL(openURL);
  // Filez's legacy viewer redirects to Pandas without preserving the page
  // fragment. Open the final viewer directly so positioning survives loading.
  const legacyViewer = url.pathname === '/v/preview/static/js/lib/pdfjs/web/viewer.html';
  if (legacyViewer) url.pathname = '/v/pandas/web/viewer.html';
  if (!Number.isSafeInteger(page) || Number(page) < 1) return legacyViewer ? url.href : openURL;
  if (['/v/pandas/web/viewer.html', '/v/preview/viewer.html'].includes(url.pathname)) {
    url.hash = `page=${page}`;
  }
  return url.href;
}

async function positionLoadedOriginal(webview: Electron.WebviewTag, page?: number): Promise<void> {
  if (!Number.isSafeInteger(page) || Number(page) < 1) return;
  const url = new URL(webview.getURL());
  if (!['/v/pandas/web/viewer.html', '/v/preview/viewer.html'].includes(url.pathname)) return;
  // Filez restores viewer history asynchronously. Use the viewer's exposed
  // page API after its initial view and page geometry have been initialized.
  await webview.executeJavaScript(`new Promise((resolve, reject) => {
    const deadline = Date.now() + 15000;
    const selectPage = () => {
      const app = window.PDFViewerApplication;
      if (!app?.isInitialViewSet || !app.pdfViewer?.pageViewsReady) {
        if (Date.now() >= deadline) {
          reject(new Error('Original viewer initialization timed out'));
          return;
        }
        setTimeout(selectPage, 50);
        return;
      }
      if (app.pagesCount < ${page}) {
        reject(new Error('Original page is outside the document'));
        return;
      }
      app.pdfViewer.currentScaleValue = 'page-fit';
      app.page = ${page};
      app.pdfViewer.scrollPageIntoView({ pageNumber: ${page} });
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (app.page === ${page}) resolve(true);
        else reject(new Error('Original page positioning failed'));
      }));
    };
    selectPage();
  })`);
}

export const KnowledgeCitationOriginalPreview = observer(function KnowledgeCitationOriginalPreview({
  href, title, page, landscape, context, fill = false, adaptiveImage = false,
}: { href: string; title: string; page?: number; landscape: boolean; context?: KnowledgeCitationContext; fill?: boolean; adaptiveImage?: boolean }) {
  useLingui();
  const viewportRef = useRef<HTMLDivElement>(null);
  const webviewRef = useRef<Electron.WebviewTag>(null);
  const [visible, setVisible] = useState(false);
  const [originalURL, setOriginalURL] = useState<string>();
  const [preview, setPreview] = useState<OriginalPreview>();
  const [blobURL, setBlobURL] = useState<string>();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const identity = enterpriseIdentityModel.state;
  const contextKey = JSON.stringify(context);
  const stableContext = useMemo<KnowledgeCitationContext | undefined>(
    () => contextKey ? JSON.parse(contextKey) as KnowledgeCitationContext : undefined,
    [contextKey],
  );
  const handleReady = useCallback(() => { setReady(true); setFailed(false); }, []);
  const handleFailure = useCallback(() => setFailed(true), []);
  const originalBuffer = useMemo(() => preview?.contentBase64
    ? Uint8Array.from(atob(preview.contentBase64), char => char.charCodeAt(0)).buffer
    : undefined, [preview?.contentBase64]);
  const extension = /\.([a-z0-9]+)$/i.exec(preview?.filename ?? '')?.[1]?.toLowerCase();
  const isImage = preview?.contentType?.startsWith('image/') ||
    ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif'].includes(extension ?? '');
  const isAudio = preview?.contentType?.startsWith('audio/') ||
    ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg'].includes(extension ?? '');
  const isVideo = preview?.contentType?.startsWith('video/') ||
    ['mp4', 'mov', 'm4v', 'webm', 'avi', 'mkv'].includes(extension ?? '');
  const isText = preview?.contentType?.startsWith('text/') ||
    ['txt', 'log', 'md', 'mdx', 'html', 'htm', 'csv', 'tsv'].includes(extension ?? '');
  const textContent = useMemo(
    () => originalBuffer && isText ? new TextDecoder().decode(originalBuffer) : undefined,
    [originalBuffer, isText],
  );
  const mediaContentType = isImage
    ? preview?.contentType?.startsWith('image/') ? preview.contentType : 'image/png'
    : isAudio
      ? preview?.contentType?.startsWith('audio/') ? preview.contentType : 'audio/mpeg'
      : isVideo
        ? preview?.contentType?.startsWith('video/') ? preview.contentType : 'video/mp4'
        : undefined;
  const adaptiveImageReady = adaptiveImage && Boolean(blobURL && isImage);

  useEffect(() => {
    if (!originalBuffer || !mediaContentType) return;
    const url = URL.createObjectURL(new Blob([originalBuffer], { type: mediaContentType }));
    setBlobURL(url);
    return () => { URL.revokeObjectURL(url); setBlobURL(undefined); };
  }, [originalBuffer, mediaContentType]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: '120px' });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setOriginalURL(undefined);
    setPreview(undefined);
    setReady(false);
    setFailed(false);
    if (!visible || identity?.status !== 'signed_in') return;
    let active = true;
    const timeout = setTimeout(() => { if (active) setFailed(true); }, 30_000);
    void resolveOriginalPreview(identity, href, stableContext)
      .then(original => {
        if (!active) return;
        if (!original?.openURL && !original?.contentBase64) {
          setFailed(true);
          return;
        }
        setPreview(original);
        if (original.openURL) setOriginalURL(positionFilezOriginalPreview(original.openURL, page));
      })
      .catch(() => {
        if (active) setFailed(true);
      }).finally(() => clearTimeout(timeout));
    return () => { active = false; clearTimeout(timeout); };
  }, [visible, identity, href, stableContext, page, revision]);

  useEffect(() => {
    if (!visible || ready || failed) return;
    const timeout = setTimeout(handleFailure, 30_000);
    return () => clearTimeout(timeout);
  }, [visible, ready, failed, handleFailure]);

  useEffect(() => {
    const webview = webviewRef.current;
    if (!originalURL || !webview) return;
    let active = true;
    let positioning = false;
    const handleReady = () => {
      if (positioning) return;
      positioning = true;
      void positionLoadedOriginal(webview, page).then(() => {
        if (active) { setReady(true); setFailed(false); }
      }).catch(() => { if (active) setFailed(true); });
    };
    const handleFailure = (event: Electron.DidFailLoadEvent) => {
      if (event.isMainFrame && event.errorCode !== -3) setFailed(true);
    };
    webview.addEventListener('did-finish-load', handleReady);
    webview.addEventListener('did-fail-load', handleFailure);
    try {
      if (webview.getURL() && !webview.isLoading()) handleReady();
    } catch {
      // A newly attached guest becomes queryable on did-finish-load.
    }
    return () => {
      active = false;
      webview.removeEventListener('did-finish-load', handleReady);
      webview.removeEventListener('did-fail-load', handleFailure);
    };
  }, [originalURL, page]);

  return (
    <div
      ref={viewportRef}
      tabIndex={-1}
      data-testid='knowledge-citation-original-preview'
      data-knowledge-citation-preview-layout={adaptiveImage ? 'adaptive-image' : 'viewer'}
      className={fill
        ? 'relative h-full w-full bg-white'
        : adaptiveImage
          ? `relative overflow-hidden rounded-[8px] ${adaptiveImageReady ? 'w-fit max-w-full bg-transparent' : 'h-[140px] w-[220px] max-w-full bg-background-deck-module-background-v2'}`
          : `relative w-full border-t border-border-clear-10-6-v2 bg-white ${landscape ? 'h-[360px]' : 'h-[520px]'}`}
    >
      {visible && !failed && originalBuffer && extension === 'docx' ? (
        <KnowledgeCitationWordPreview buffer={originalBuffer} anchor={stableContext?.anchor}
          matchContent={preview?.contextBlocks?.find(block => block.position === 'match')?.content}
          onReady={handleReady} onFailure={handleFailure} />
      ) : visible && !failed && originalBuffer && extension === 'xlsx' ? (
        <KnowledgeCitationSpreadsheetPreview buffer={originalBuffer} anchor={stableContext?.anchor}
          onReady={handleReady} onFailure={handleFailure} />
      ) : visible && !failed && originalBuffer && extension === 'pdf' ? (
        <KnowledgeCitationPdfPreview buffer={originalBuffer} page={page} onReady={handleReady} onFailure={handleFailure} />
      ) : visible && !failed && originalBuffer && extension === 'pptx' ? (
        <PptxPreview data={originalBuffer} initialSlide={page} renderMode='list' className='size-full overflow-auto'
          onReady={handleReady} onError={handleFailure} />
      ) : visible && !failed && blobURL && isImage ? (
        <img
          src={blobURL}
          alt={title}
          className={adaptiveImage
            ? 'block h-auto max-h-[360px] w-auto max-w-full rounded-[8px] object-contain'
            : 'size-full object-contain'}
          onLoad={handleReady}
          onError={handleFailure}
        />
      ) : visible && !failed && blobURL && isAudio ? (
        <div className='flex size-full items-center justify-center bg-background-deck-module-background-v2 p-6'>
          {/* biome-ignore lint/a11y/useMediaCaption: The cited source does not provide a caption track. */}
          <audio
            controls
            src={blobURL}
            className='w-full max-w-[560px]'
            onLoadedMetadata={event => {
              const start = stableContext?.anchor?.time_range_ms?.[0];
              if (typeof start === 'number' && start >= 0) event.currentTarget.currentTime = start / 1_000;
            }}
            onCanPlay={handleReady}
            onError={handleFailure}
          />
        </div>
      ) : visible && !failed && blobURL && isVideo ? (
        <div className='flex size-full items-center justify-center bg-black p-4'>
          {/* biome-ignore lint/a11y/useMediaCaption: The cited source does not provide a caption track. */}
          <video
            controls
            src={blobURL}
            className='max-h-full max-w-full'
            onLoadedMetadata={event => {
              const start = stableContext?.anchor?.time_range_ms?.[0];
              if (typeof start === 'number' && start >= 0) event.currentTarget.currentTime = start / 1_000;
            }}
            onCanPlay={handleReady}
            onError={handleFailure}
          />
        </div>
      ) : visible && !failed && textContent !== undefined ? (
        <pre className='size-full overflow-auto whitespace-pre-wrap break-words bg-white p-5 text-[13px] leading-6 text-black-clear-85-v2'>
          {textContent}
        </pre>
      ) : visible && originalURL && !failed ? (
        <webview
          key={originalURL}
          ref={webviewRef}
          src={originalURL}
          title={title}
          partition={BROWSER_SESSION_PARTITION}
          webpreferences='contextIsolation=yes,nodeIntegration=no,nativeWindowOpen=no'
          className='absolute inset-0 size-full'
        />
      ) : null}
      {visible && (!ready || failed) ? (
        <div className='absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background-deck-module-background-v2 text-[12px] text-black-clear-65-v2'>
          {failed ? (
            <>
              <span>{t`Unable to open this link`}</span>
              <button type='button' className='rounded border border-border-clear-10-6-v2 px-3 py-1.5' onClick={() => setRevision(value => value + 1)}>
                {t`Retry`}
              </button>
            </>
          ) : <Spinner size='sm' />}
        </div>
      ) : null}
    </div>
  );
});

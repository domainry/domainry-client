import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { useService } from '@verdent/service-store-sdk';
import { observer } from 'mobx-react-lite';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ThemeStore } from '../../../models/theme';
import type { EditorGroup, IEditorTabState } from '../../../services/editor/EditorGroup';
import type { MediaEditorInput } from '../../../services/editor/MediaEditorInput';
import { resolveProjectFilePreviewUrl } from '../../../services/editor/projectFilePreviewUrl';
import { joinPathSegments } from '../../../utils/filePath';
import { FileBreadcrumb } from './FileBreadcrumb';

function buildMediaDataUrl(fileUri: string, isVideo: boolean, bgColor: string): string {
  const tag = isVideo ? 'video' : 'audio';
  const escapedUrl = fileUri.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const html = `<!DOCTYPE html>
<html><head><style>
html,body{margin:0;padding:0;height:100%;display:flex;align-items:center;justify-content:center;background:${bgColor};overflow:hidden}
${tag}{max-width:100%;max-height:100%}
</style></head><body>
<${tag} controls src="${escapedUrl}"></${tag}>
</body></html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

export interface MediaEditorPaneProps {
  input: MediaEditorInput;
  tabState: IEditorTabState;
  editorGroup: EditorGroup;
}

export const MediaEditorPane: React.FC<MediaEditorPaneProps> = observer(({ input }) => {
  useLingui();
  const webviewRef = useRef<Electron.WebviewTag>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const themeStore = useService(ThemeStore);
  const isDarkMode = themeStore.useStore(() => themeStore.isDarkMode());

  const isVideo = input.mediaType === 'video';
  const bgColor = isDarkMode ? '#222225' : '#f9f9fa';
  const previewRevision = input.previewRevision;

  useEffect(() => {
    const webview = webviewRef.current;
    if (!webview) return;

    if (!input.workingDir) {
      setError(t`No active workspace`);
      setLoading(false);
      return;
    }

    const fullPath = joinPathSegments(input.workingDir, input.filePath);

    setLoading(true);
    setError(null);

    let mediaLoaded = false;
    let cleaned = false;

    const onMediaReady = () => {
      mediaLoaded = true;
      setLoading(false);
      setError(null);
    };

    const onFail = () => {
      if (mediaLoaded) return;
      setError(isVideo ? t`Failed to load video file` : t`Failed to load audio file`);
      setLoading(false);
    };

    const onInitialReady = async () => {
      if (cleaned) return;
      webview.removeEventListener('dom-ready', onInitialReady);
      let fileUrl: string;
      try {
        fileUrl = await resolveProjectFilePreviewUrl({
          filePath: fullPath,
          projectId: input.projectId,
          projectSource: input.projectSource,
        });
      } catch {
        onFail();
        return;
      }
      if (cleaned) return;
      const dataUrl = buildMediaDataUrl(fileUrl, isVideo, bgColor);
      webview.addEventListener('dom-ready', onMediaReady);
      webview.addEventListener('did-fail-load', onFail);
      webview.loadURL(dataUrl);
    };

    webview.addEventListener('dom-ready', onInitialReady);

    return () => {
      cleaned = true;
      webview.removeEventListener('dom-ready', onInitialReady);
      webview.removeEventListener('dom-ready', onMediaReady);
      webview.removeEventListener('did-fail-load', onFail);
    };
  }, [
    input.filePath,
    input.projectId,
    input.projectSource,
    input.workingDir,
    isVideo,
    bgColor,
    previewRevision,
    reloadKey,
  ]);

  const handleRetry = useCallback(() => {
    setReloadKey(prev => prev + 1);
  }, []);

  if (error) {
    return (
      <div className='flex flex-col items-center justify-center h-full text-danger'>
        <div className='text-sm font-medium mb-2'>
          {isVideo ? t`Failed to load video` : t`Failed to load audio`}
        </div>
        <div className='text-xs mb-4'>{error}</div>
        <button
          type='button'
          className='px-3 py-1 text-xs rounded bg-default-900 text-default-0'
          onClick={handleRetry}
        >
          <Trans>Retry</Trans>
        </button>
      </div>
    );
  }

  return (
    <div className='flex flex-col h-full relative'>
      <FileBreadcrumb filePath={input.filePath} />
      {loading && (
        <div className='absolute inset-0 flex flex-col items-center justify-center text-default-400 bg-background-deck-module-background-v2 z-10'>
          <div className='text-sm font-medium mb-2'>
            {isVideo ? <Trans>Loading video…</Trans> : <Trans>Loading audio…</Trans>}
          </div>
        </div>
      )}
      <webview
        key={`${reloadKey}:${previewRevision}`}
        ref={webviewRef}
        src='about:blank'
        className='flex-1 w-full'
      />
    </div>
  );
});

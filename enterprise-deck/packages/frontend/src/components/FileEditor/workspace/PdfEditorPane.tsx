/**
 * PdfEditorPane - Renders PDF documents using Chromium's built-in PDF viewer
 */

import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { observer } from 'mobx-react-lite';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { EditorGroup, IEditorTabState } from '../../../services/editor/EditorGroup';
import type { PdfEditorInput } from '../../../services/editor/PdfEditorInput';
import { resolveProjectFilePreviewUrl } from '../../../services/editor/projectFilePreviewUrl';
import { isAbsolutePath, joinPathSegments } from '../../../utils/filePath';
import { FileBreadcrumb } from './FileBreadcrumb';

export interface PdfEditorPaneProps {
  input: PdfEditorInput;
  tabState: IEditorTabState;
  editorGroup: EditorGroup;
}

export const PdfEditorPane: React.FC<PdfEditorPaneProps> = observer(({ input }) => {
  useLingui();
  const webviewRef = useRef<Electron.WebviewTag>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const previewRevision = input.previewRevision;

  useEffect(() => {
    let disposed = false;
    // Resolve to an absolute filesystem path. Three regimes:
    //  - filePath is already absolute -> use as-is
    //  - project workspace bound -> join against project path
    //  - standalone (manager) -> join against input.workingDir
    const filePathIsAbsolute = isAbsolutePath(input.filePath);
    let fullPath: string | null = null;
    if (filePathIsAbsolute) {
      fullPath = input.filePath;
    } else if (input.workingDir) {
      fullPath = joinPathSegments(input.workingDir, input.filePath);
    }

    if (!fullPath) {
      setError(t`No active workspace`);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setPdfUrl(null);
    void resolveProjectFilePreviewUrl({
      filePath: fullPath,
      projectId: input.projectId,
      projectSource: input.projectSource,
    })
      .then(url => {
        if (!disposed) setPdfUrl(url);
      })
      .catch(error => {
        if (disposed) return;
        setError(error instanceof Error ? error.message : t`Failed to load PDF file`);
        setLoading(false);
      });

    return () => {
      disposed = true;
    };
  }, [
    input.filePath,
    input.projectId,
    input.projectSource,
    input.workingDir,
    previewRevision,
    reloadKey,
  ]);

  const handleLoad = useCallback(() => {
    setLoading(false);
    setError(null);
  }, []);

  const handleError = useCallback(() => {
    setError(t`Failed to load PDF file`);
    setLoading(false);
  }, []);

  useEffect(() => {
    const webview = webviewRef.current;
    if (!webview || !pdfUrl) return;

    webview.addEventListener('dom-ready', handleLoad);
    webview.addEventListener('did-fail-load', handleError);

    return () => {
      webview.removeEventListener('dom-ready', handleLoad);
      webview.removeEventListener('did-fail-load', handleError);
    };
  }, [handleLoad, handleError, pdfUrl]);

  const handleRetry = useCallback(() => {
    setReloadKey(prev => prev + 1);
  }, []);

  if (error) {
    return (
      <div className='flex flex-col items-center justify-center h-full text-danger'>
        <div className='text-sm font-medium mb-2'>{t`Failed to load PDF`}</div>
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
    <div className='flex flex-col h-full'>
      <FileBreadcrumb filePath={input.filePath} />
      {loading && (
        <div className='absolute inset-0 flex flex-col items-center justify-center text-default-400 bg-background-deck-module-background-v2 z-10'>
          <div className='text-sm font-medium mb-2'>
            <Trans>Loading PDF…</Trans>
          </div>
        </div>
      )}
      {pdfUrl && (
        <webview
          key={`${reloadKey}:${previewRevision}`}
          ref={webviewRef}
          src={pdfUrl}
          className='flex-1 w-full'
        />
      )}
    </div>
  );
});
